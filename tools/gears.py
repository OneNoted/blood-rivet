import cmath
import math
import tempfile
from pathlib import Path

from assembly import read_obj, rows
from drawing import svg_paths
from geometry import closed
from proof import run


SOURCE = "examples/reducer.riv"
PRESSURE = math.radians(20)


def check_flanks(path, name, count, large):
    module = 2000
    loss = 120
    pitch = module * count / 2
    base = pitch * math.cos(PRESSURE)
    root = pitch - 1.25 * module
    tip = pitch + module
    half = (math.pi * module / 2 - loss) / (2 * pitch)
    base_angle = half + math.tan(PRESSURE) - PRESSURE
    run("cut", SOURCE, path, f"--part={name}", f"large={large}")
    contour = svg_paths(path)[-1]
    lower = []
    if root < base:
        lower.append(cmath.rect(root, -base_angle))
    for lo, hi in [(max(base, root), pitch), (pitch, tip)]:
        for i in range(3):
            radius = lo + i * (hi - lo) / 3
            roll = math.sqrt((radius**2 - base**2) / base**2)
            lower.append(cmath.rect(base, roll - base_angle) * complex(1, -roll))
    roll = math.sqrt((tip**2 - base**2) / base**2)
    lower.append(cmath.rect(base, roll - base_angle) * complex(1, -roll))
    tooth = lower + [complex(tip)] + [z.conjugate() for z in reversed(lower)]
    tooth.append(cmath.rect(root, math.pi / count))
    assert len(contour) == len(tooth) * count
    for i, (x, y) in enumerate(contour):
        k, j = divmod(i, len(tooth))
        expected = tooth[j] * cmath.rect(1, math.tau * k / count)
        assert (round(expected.real), round(expected.imag)) == (x, y)
    print(f"Verified the Cartesian involute at all {len(contour)} outer points of the {count}-tooth gear")


def check_pair(large):
    text = run("mesh", SOURCE, "primary", "secondary", f"large={large}", "input=17")
    values = dict(pair.split("=") for pair in text.split())
    nominal = 20 + large
    assert float(values["center_mm"]) == nominal
    assert float(values["backlash_mm"]) == 0.24
    assert float(values["phase_error_mm"]) < 0.001
    assert values["contact"] == "apart"
    length = sum(math.sqrt((pitch + 2)**2 - (pitch * math.cos(PRESSURE))**2)
                 for pitch in (20, large)) - nominal * math.sin(PRESSURE)
    assert abs(float(values["contact_ratio"]) - length / (math.tau * math.cos(PRESSURE))) < 5e-7


def check_spin(folder):
    samples = rows("sweep", SOURCE, "input", "73")
    assert len(samples) == 74 and all(row["contact"] == "clear" for row in samples)
    path = folder / "moving.obj"
    run("obj", SOURCE, path, "input=213")
    objects = read_obj(path)
    closed(objects["primary"], 2 - 2 * 5)
    closed(objects["secondary"], 2 - 2 * 9)
    print("Checked 74 poses over a full revolution and both shells of the turned reducer")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as work:
        folder = Path(work)
        check_flanks(folder / "driver.svg", "driver", 20, 40)
        for large in (40, 45):
            check_flanks(folder / f"driven{large}.svg", "driven", large, large)
            check_pair(large)
        check_spin(folder)
