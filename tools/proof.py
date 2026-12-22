import random
import subprocess
import tempfile
from pathlib import Path

from geometry import closed, read_stl
from drawing import contours
from holes import patterns, perforated


def run(*args, expected=0):
    proc = subprocess.run(["transfusion", "run", "--", *args], capture_output=True, text=True)
    assert proc.returncode == expected, (args, proc)
    return proc.stdout


def check_forks(folder):
    source = "examples/fork.riv"
    rng = random.Random(8901)
    for i in range(24):
        length = rng.randrange(70, 110)
        width = rng.randrange(36, 64)
        reach = rng.randrange(17, 44)
        chamfer = rng.randrange(1, 5)
        gap = rng.randrange(6, 18)
        stock = rng.randrange(3, 10)
        values = [length, width, reach, chamfer, gap, stock]
        names = ["length", "width", "reach", "chamfer", "gap", "stock"]
        output = folder / f"part-{i}.stl"
        report = run("stl", source, output, *(f"{k}={v}" for k, v in zip(names, values, strict=True)))
        mesh = read_stl(output)
        vertices, volume6 = closed(mesh)
        volume = (length * width - reach * gap - 3 * chamfer**2) * stock
        assert f"volume_mm3={volume}.0000000000" in report
        assert len(vertices) == 28 and len(mesh) == 52
        assert volume6 == volume * 6 * 10**9
        assert all((length * 1000, side * (gap * 500 + chamfer * 1000), 0) in vertices for side in (-1, 1))
    print("Matched 24 fork variants to independent stock subtraction and paired every directed edge")


def check_errors(folder):
    path = folder / "out.stl"
    for override in ("gap=99", "stock=0", "width=13.005", "typo=6", "length=-1001", "length=-10", "gap=-6", "reach=2", "chamfer=6"):
        run("stl", "examples/fork.riv", path, override, expected=2)
        assert not path.exists()
    path.write_text("protected")
    run("stl", "examples/fork.riv", path, expected=3)
    assert path.read_text() == "protected"
    print("Rejected invalid parameters before writing and preserved existing output")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as work:
        check_forks(Path(work))
        patterns(Path(work), run)
        perforated(Path(work), run)
        check_errors(Path(work))
        contours(Path(work), run)
