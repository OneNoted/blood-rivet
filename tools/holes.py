from math import cos, sin, tau
from random import Random

from geometry import closed, read_stl


def area2(radius, n):
    points = [(round(radius * cos(i * tau / n)), round(radius * sin(i * tau / n))) for i in range(n)]
    return sum(x * v - y * u for (x, y), (u, v) in zip(points, points[1:] + points[:1], strict=True))


def patterns(folder, run):
    for pitch, radius, depth in [(27, 3200, 5), (24, 4500, 10), (30, 2500, 2)]:
        path = folder / f"flange-{pitch}.stl"
        run("stl", "examples/flange.riv", path, f"pitch={pitch}", f"drill={radius / 1000}", f"thickness={depth}")
        area = area2(38000, 64) - area2(12000, 32) - 4 * area2(radius, 16)
        verts, volume6 = closed(read_stl(path), 2 - 2 * 5)
        assert len(verts) == 320 and volume6 == area * depth * 3000
        for x, y in ((pitch, 0), (0, pitch), (-pitch, 0), (0, -pitch)):
            assert (1000 * x + radius, 1000 * y, 0) in verts
    for length in (39, 72, 96, 123):
        path = folder / f"link-{length}.stl"
        run("stl", "examples/adjuster.riv", path, f"length={length}")
        blank = area2(12000, 48) + 4 * 12000 * length * 1000
        slot = area2(3000, 32) + 4 * 3000 * (length * 2 // 3) * 1000
        opening = area2(5000, 32)
        verts, volume6 = closed(read_stl(path), -2)
        assert len(verts) == 232 and volume6 == (blank - slot - opening) * 12000
    print("Matched seven perforated solids to snapped polygon areas and bolt center locations")


def perforated(folder, run):
    rng = Random(97)
    sites = [(15 * x, 15 * y) for x in range(-2, 3) for y in range(-2, 3)]
    for i in range(12):
        holes = [f"bore {x} {y} 3 8" for x, y in sites if rng.random() < 0.6]
        rng.shuffle(holes)
        source = folder / f"drill-{i}.riv"
        path = source.with_suffix(".stl")
        frame = ["part plate", "point -40 -40", "point 40 -40", "point 40 40", "point -40 40"]
        source.write_text("\n".join([*frame, *holes, "extrude 1"]))
        run("stl", source, path)
        _, volume6 = closed(read_stl(path), 2 - 2 * len(holes))
        assert volume6 == 3000 * (2 * 80000**2 - len(holes) * area2(3000, 8))
    print("Verified 12 shuffled drilling patterns with up to 21 through-holes")
