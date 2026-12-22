import json
import math
import re
import tempfile
from pathlib import Path

from assembly import rows
from geometry import closed
from proof import run
from studio import inspect

SOURCE = "examples/meridian.riv"
DENSITY = {"steel": 7.8, "nickel": 8.9, "blued": 7.8, "slate": 2.7, "brass": 8.5, "bronze": 8.7}


def polygon_integrals(part):
    points = [complex(x, y) / 1000 for x, y, _ in part["vertices"]]
    bounds = part["bounds"]
    area = 0
    centroid = 0j
    polar = 0
    for first, last in zip(bounds, bounds[1:]):
        contour = points[first:last]
        for a, b in zip(contour, contour[1:] + contour[:1], strict=True):
            product = a.conjugate() * b
            area += product.imag / 2
            centroid += (a + b) * product.imag / 6
            polar += (abs(a)**2 + product.real + abs(b)**2) * product.imag / 12
    centroid /= area
    volume = area * part["height"] / 1000
    assert abs(volume - part["volume_mm3"]) < 1e-6
    mass = volume * DENSITY[part["material"]] / 1000
    assert abs(mass - part["mass_g"]) <= 5.01e-7
    return mass, centroid, mass * (polar / area - abs(centroid)**2)


def mass_check(scene):
    result = rows("mass", SOURCE)
    total = result.pop()
    bodies = scene["instances"]
    assert len(bodies) == len(result) == 23
    weight, moment, inertia, z = 0, 0j, 0, 0
    for body, record in zip(bodies, result, strict=True):
        assert record["instance"] == body["name"]
        part = scene["parts"][body["part"]]
        grams, local, polar = polygon_integrals(part)
        x, y, level, angle = body["pose"]
        world = local * math.e**(1j * math.radians(angle / 1000)) + complex(x, y) / 1000
        assert abs(world - complex(float(record["cx_mm"]), float(record["cy_mm"]))) < 0.000001
        assert abs(polar - float(record["iz_g_mm2"])) < 1e-5
        weight += grams
        moment += world * grams
        z += grams * (level + part["height"] / 2) / 1000
        inertia += polar + grams * abs(world)**2
    assert total["instance"] == "TOTAL"
    assert abs(float(total["mass_g"]) - weight) < 1e-6
    assert abs(float(total["cz_mm"]) - z / weight) < 1e-6
    assert abs(float(total["iz_g_mm2"]) - (inertia - abs(moment)**2 / weight)) < 1e-5
    print(f"Verified the mass and axial inertia of 23 bodies by contour integration ({weight:.6f} g)")


def mechanism(scene):
    assert scene["design"] == "Meridian"
    assert scene["motors"][0]["unit"] == "min"
    bodies = {b["name"]: b for b in scene["instances"]}
    assert bodies["input"]["drive"] == [0, -6, 1]
    assert bodies["transfer"]["drive"] == [0, 2, 1]
    assert bodies["output"]["drive"] == [0, -1, 2]
    assert bodies["minutes"]["pose"][3] == -3660000 and bodies["hours"]["pose"][3] == -305000
    for p in scene["parts"]:
        vertices = [tuple(v) for v in p["vertices"]]
        faces = [tuple(vertices[i] for i in f) for f in p["faces"]]
        closed(faces, 2 - 2 * (len(p["bounds"]) - 2))
    report = run("train", SOURCE)
    assert report.count("contact=apart") == 2 and report.count("phase_error_mm=0.000000") == 2
    assert not scene["trail"]["events"]
    assert len(scene["trail"]["samples"]) == 74
    for time, x, y, z, angle in scene["trail"]["samples"]:
        assert angle == -6 * time and z == 17250
        radians = math.radians(6 * time / 1000)
        expected = 69000 * complex(math.sin(radians), math.cos(radians))
        assert abs(complex(x, y) - expected) < 0.71
    print("Verified both reductions, all local shells and 74 poses over twelve hours")


def inspect_studio(page, html):
    exercise = """
    const result = document.createElement('pre');
    result.id = 'verification';
    result.textContent = 'FAILED';
    document.body.append(result);
    const labels = [];
    for (const t of [610, 0, 145, 720]) {
        el('position').value = t * 1000;
        el('position').oninput();
        el('position').onchange();
        view.draw(doc);
        const hours = doc.bodies.find(b => b.item.name === 'hours');
        const minutes = doc.bodies.find(b => b.item.name === 'minutes');
        if (doc.error || hours.pose[3] !== -500*t || minutes.pose[3] !== -6000*t) throw Error('timing');
        if (!view.raster.ids.includes(minutes.index)) throw Error('invisible hand');
        labels.push(el('clock').textContent);
    }
    result.textContent = btoa(labels.join(','));
    """
    page.write_text(html.replace("</body>", f"<script>{exercise}</script></body>"))
    assert inspect(page, 1320, 820) == "10:10:00,00:00:00,02:25:00,12:00:00"
    print("Changed four clock settings in a standalone browser and verified both hands")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as work:
        page = Path(work) / "clock.html"
        run("view", SOURCE, page, "--trail=time:73:minutes:tip")
        html = page.read_text()
        data = json.loads(re.search('<script id="data"[^>]+>(.*?)</script>', html, re.S).group(1))
        mass_check(data)
        mechanism(data)
        inspect_studio(page, html)
