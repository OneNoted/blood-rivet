import math
import re
import subprocess
import tempfile
from pathlib import Path

from assembly import read_obj, rows
from proof import run


def draw(folder, commands):
    script = "pload MODELING XDE; " + "; ".join(f"puts [{command}]" for command in commands) + "; exit"
    proc = subprocess.run(["DRAWEXE", "-b", "-c", script], capture_output=True, text=True, cwd=folder, check=True)
    return proc.stdout


def part(folder, name, *options):
    source = f"examples/{name}.riv"
    file = folder / f"{name}.step"
    run("step", source, file, *options)
    commands = [
        f"stepread {file.name} part *", "checkshape part_1", "vprops part_1 -full", "sprops part_1 -full",
        f"ReadStep D {file.name}", "XGetVolume D 0:1:1:1", "XGetArea D 0:1:1:1", "XGetCentroid D 0:1:1:1"
    ]
    reply = draw(folder, commands)
    assert "This shape seems to be valid" in reply, reply[:500]
    mass, area = map(float, re.findall(r"Mass :\s*([^\s]+)", reply))
    center = list(map(float, re.findall(r"\n[XYZ] = (\S+)", reply)[:3]))
    volume, surface, centroid = reply.splitlines()[-3:]
    assert math.isclose(mass, float(volume), abs_tol=1e-8)
    assert math.isclose(area, float(surface), abs_tol=5.1e-7)
    assert math.dist(center, list(map(float, centroid.split()))) < 1e-6
    print(f"{name} validated volume, surface and centroid against native CAD integration")


def material(folder):
    source = "examples/meridian.riv"
    run("step", source, folder / "nickel.step", "--part=head")
    draw(folder, ["ReadStep D nickel.step", "WriteStep D again.step"])
    data = (folder / "again.step").read_text().replace("\n", "")
    assert "DESCRIPTIVE_REPRESENTATION_ITEM('nickel'" in data
    assert "POSITIVE_RATIO_MEASURE(8.9)" in data
    rgb = re.search(r"COLOUR_RGB\('',([^)]*)\)", data)
    assert [round(255 * float(x)) for x in rgb[1].split(",")] == list(bytes.fromhex("DDECF2"))
    print("Recovering nickel material, density and color from XDE re-export succeeded")


def assembly(folder, name, *options):
    source = f"examples/{name}.riv"
    file = folder / f"{name}.step"
    run("step", source, file, *options)
    obj = file.with_suffix(".obj")
    run("obj", source, obj, *options)
    groups = read_obj(obj)
    bill = rows("bom", source, *options)
    volume = sum(float(r["volume_mm3"]) * int(r["quantity"]) for r in bill)
    commands = [
        f"stepread {file.name} a *", "checkshape a_1", "nbshapes a_1 -t", "vprops a_1 -full",
        "explode a_1 so", *(f"bounding a_1_{i+1} -optimal -print" for i in range(len(groups))),
        f"ReadStep D {file.name}", "XDumpAssemblyTree D -names"
    ]
    result = draw(folder, commands)
    assert "This shape seems to be valid" in result
    assert int(re.search(r"SOLID\s+: (\d+)", result)[1]) == len(groups)
    assert math.isclose(float(re.search(r"Mass :\s*(\S+)", result)[1]), volume, rel_tol=1e-9)
    bounds = re.findall(r"[XYZ]-range: (\S+) (\S+)", result)
    assert len(bounds) == len(groups) * 3
    for i, (instance, faces) in enumerate(groups.items()):
        assert f"/{instance}\n" in result
        for axis in range(3):
            values = [point[axis] / 1000 for face in faces for point in face]
            low, high = map(float, bounds[3 * i + axis])
            assert abs(low - min(values)) < 0.000501 and abs(high - max(values)) < 0.000501
    print(f"{name} verified assembly tree, volume, bounds and locations of {len(groups)} solids")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as work:
        root = Path(work)
        for example in ("flange", "adjuster", "fork"):
            part(root, example)
        material(root)
        assembly(root, "indicator", "angle=-23.75")
        assembly(root, "arm", "swing=31")
        assembly(root, "reducer", "input=117")
