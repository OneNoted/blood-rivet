import csv
import math
import re
import subprocess
import tempfile
from pathlib import Path

RIVET = Path("build/rivet").resolve()


def rivet(*words):
    return subprocess.run([RIVET, *words], capture_output=True, text=True, check=True).stdout


def open_cascade(folder, *commands):
    script = "pload MODELING XDE; " + "; ".join(f"puts [{command}]" for command in commands) + "; exit"
    return subprocess.run(["DRAWEXE", "-b", "-c", script], capture_output=True, text=True, cwd=folder, check=True).stdout


def bodies(path):
    groups = {}
    for line in path.read_text().splitlines():
        kind, *words = line.split()
        if kind == "o":
            groups[words[0]] = []
            points = groups[words[0]]
        if kind == "v":
            points.append([float(word) for word in words])
    return groups


def check_part(folder, name):
    rivet("export", f"examples/{name}.riv", folder / f"{name}.step")
    reply = open_cascade(
        folder, f"stepread {name}.step part *", "checkshape part_1", "vprops part_1 -full", "sprops part_1 -full",
        f"ReadStep D {name}.step", "XGetVolume D 0:1:1:1", "XGetArea D 0:1:1:1", "XGetCentroid D 0:1:1:1")
    assert "This shape seems to be valid" in reply, reply
    volume, area = map(float, re.findall(r"Mass :\s*([^\s]+)", reply))
    center = [float(value) for value in re.findall(r"\n[XYZ] = (\S+)", reply)[:3]]
    written_volume, written_area, written_center = reply.splitlines()[-3:]
    assert math.isclose(volume, float(written_volume), abs_tol=1e-8)
    assert math.isclose(area, float(written_area), abs_tol=5.1e-7)
    assert math.dist(center, [float(value) for value in written_center.split()]) < 1e-6
    print(f"{name}: a valid solid, and its volume, surface and center are the ones written in the file")


def check_material(folder):
    rivet("export", "examples/meridian.riv", folder / "nickel.step", "--part", "head")
    open_cascade(folder, "ReadStep D nickel.step", "WriteStep D again.step")
    again = (folder / "again.step").read_text().replace("\n", "")
    color = re.search(r"COLOUR_RGB\('',([^)]*)\)", again)[1].split(",")
    assert "DESCRIPTIVE_REPRESENTATION_ITEM('nickel'" in again and "POSITIVE_RATIO_MEASURE(8.9)" in again
    assert [round(255 * float(share)) for share in color] == list(bytes.fromhex("DDECF2"))
    print("head: material, density and color survive a round trip")


def check_assembly(folder, name, setting):
    source = f"examples/{name}.riv"
    rivet("export", source, folder / f"{name}.step", setting)
    rivet("export", source, folder / f"{name}.obj", setting)
    groups = bodies(folder / f"{name}.obj")
    bill = csv.DictReader(rivet("bom", source, setting).splitlines())
    volume = sum(float(row["volume_mm3"]) * int(row["quantity"]) for row in bill)
    reply = open_cascade(
        folder, f"stepread {name}.step a *", "checkshape a_1", "nbshapes a_1 -t", "vprops a_1 -full", "explode a_1 so",
        *(f"bounding a_1_{i + 1} -optimal -print" for i in range(len(groups))), f"ReadStep D {name}.step", "XDumpAssemblyTree D -names")
    assert "This shape seems to be valid" in reply, reply
    assert int(re.search(r"SOLID\s+: (\d+)", reply)[1]) == len(groups)
    assert math.isclose(float(re.search(r"Mass :\s*(\S+)", reply)[1]), volume, rel_tol=1e-9)
    ranges = [tuple(map(float, pair)) for pair in re.findall(r"[XYZ]-range: (\S+) (\S+)", reply)]
    assert len(ranges) == 3 * len(groups)
    for i, (instance, points) in enumerate(groups.items()):
        assert f"/{instance}\n" in reply
        for axis in range(3):
            low, high = ranges[3 * i + axis]
            values = [point[axis] for point in points]
            assert abs(low - min(values)) < 0.000501 and abs(high - max(values)) < 0.000501
    print(f"{name}: {len(groups)} named solids stand where the OBJ export puts them")


with tempfile.TemporaryDirectory() as work:
    for example in ("flange", "adjuster", "fork"):
        check_part(Path(work), example)
    check_material(Path(work))
    for example, motor in (("indicator", "angle=-23.75"), ("arm", "swing=31"), ("reducer", "input=117"), ("ram", "turn=200")):
        check_assembly(Path(work), example, motor)
