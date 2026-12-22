import json
import math
import tempfile
from fractions import Fraction
from pathlib import Path

from assembly import rows
from proof import run


model = """param rise 0
part frame
point -20 -20
point 20 -20
point 20 20
point -20 20
hole
point 14 0
point 0 14
point -14 0
point 0 -14
extrude 1

part blade
point -10 -1
point 10 -1
point 10 1
point -10 1
extrude 1

place rim frame 0 0 0
place vane blade 0 0 rise
motor theta 0 0 360
drive vane theta 1 1
"""


def exact_gap(angle, rise):
    t = math.radians(angle)
    x, y = math.cos(t), math.sin(t)
    extent = max(abs(round(a * x - b * y)) + abs(round(a * y + b * x))
                 for a in (-10000, 10000) for b in (-1000, 1000))
    remaining = 14000 - extent
    z = max(0, abs(rise) - 1000)
    return Fraction(max(0, remaining) ** 2, 2) + z * z, remaining


def verify(work, rise, target):
    path = work / "blade.riv"
    path.write_text(model)
    options = [f"rise={rise / 1000:.3f}"]
    limit = f"{target / 1000:.3f}"
    readings = rows("gauge", path, "theta", "180", "rim", "vane", limit, *options, expected=4)
    scene = work / f"review{rise}.json"
    run("scene", path, scene, "--trail=theta:180:vane:origin", f"--gauge=rim:vane:{limit}", *options)
    gauge = json.loads(scene.read_text())["trail"]["gauge"]
    failures = 0
    assert len(readings) == len(gauge["values"]) == 181
    for i, (row, measurement) in enumerate(zip(readings, gauge["values"], strict=True)):
        square, slack = exact_gap(2 * i, rise)
        intrusion = slack < 0 and abs(rise) < 1000
        failed = intrusion or square < target * target
        failures += failed
        assert failed == (row["result"] == "fail") == measurement[1]
        assert intrusion == (row["contact"] == "overlap")
        a, b = [tuple(float(row[f"{item}{axis}_mm"]) * 1000 for axis in "xyz") for item in "ab"]
        assert abs(math.dist(a, b) - math.sqrt(square)) < 0.002
        assert abs(abs(a[0]) + abs(a[1]) - 14000) < 0.002 or slack <= 0
        assert abs(math.sqrt(square) - float(row["gap_mm"]) * 1000) <= 0.000501
        assert abs(math.sqrt(square) - measurement[0]) <= 0.00000051
        assert max(abs(p - q) for p, q in zip((*a, *b), measurement[3:], strict=True)) < 0.000501
    assert 0 < failures == gauge["failures"] < len(readings)
    assert gauge["values"][gauge["closest"]][0] == min(point[0] for point in gauge["values"])
    print(f"Matched exact oblique clearance, verdict and both witness points at 181 angles with rise {rise} µm")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as work:
        verify(Path(work), 0, 0)
        verify(Path(work), -1000, 300)
        verify(Path(work), 3000, 2250)
