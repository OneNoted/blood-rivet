import csv
import math
import random
import tempfile
from pathlib import Path

from geometry import closed, microns, read_stl
from proof import run


def rows(*args, expected=0):
    return list(csv.DictReader(run(*args, expected=expected).splitlines()))


def read_obj(path):
    vertices = [None]
    groups = {}
    for line in path.read_text().splitlines():
        op, *fields = line.split()
        match op:
            case "o":
                name, = fields
                assert name not in groups
                groups[name] = []
                base = len(vertices)
            case "v":
                assert len(fields) == 3
                vertices.append(tuple(map(microns, fields)))
            case "s":
                assert fields == ["off"]
            case "f":
                indices = tuple(map(int, fields))
                assert len(indices) == 3 and min(indices) >= base
                groups[name].append(tuple(vertices[i] for i in indices))
            case _:
                raise AssertionError(line)
    return groups


def transform(point, pose):
    x, y, z = point
    a = math.radians(float(pose["angle_deg"]))
    c, s = math.cos(a), math.sin(a)
    return (microns(pose["x_mm"]) + round(c * x - s * y),
            microns(pose["y_mm"]) + round(s * x + c * y),
            microns(pose["z_mm"]) + z)


def compare(work, source, *params):
    obj = work / "scene.obj"
    stl = work / "scene.stl"
    run("obj", source, obj, *params)
    run("stl", source, stl, *params)
    groups = read_obj(obj)
    assert sum(groups.values(), []) == read_stl(stl)
    poses = rows("placements", source, *params)
    assert list(groups) == [row["instance"] for row in poses]
    for part in rows("bom", source, *params):
        name = part["part"]
        local = work / f"{name}.stl"
        run("stl", source, local, f"--part={name}", *params)
        triangles = read_stl(local)
        euler = 2 - 2 * int(part["holes"])
        _, volume6 = closed(triangles, euler)
        assert abs(volume6 / 6e9 - float(part["volume_mm3"])) < 1e-8
        matches = [p for p in poses if p["part"] == name]
        assert len(matches) == int(part["quantity"])
        for pose in matches:
            placed = groups[pose["instance"]]
            closed(placed, euler)
            expected = [tuple(transform(p, pose) for p in t) for t in triangles]
            assert placed == expected
    return groups


def contacts(work):
    rng = random.Random(147)
    source = work / "blocks.riv"
    code = ["part bar", "point 0 0", "point 4 0", "point 4 3", "point 0 3", "extrude 2"]
    expected = {}
    blocks = []
    for i in range(60):
        start = tuple(rng.randrange(12) for _ in range(3))
        for j, other in enumerate(blocks):
            x, y, z = [size - abs(a - b) for a, b, size in zip(start, other, (4, 3, 2))]
            if min(x, y, z) < 0:
                continue
            if min(x, y) == 0:
                kind = "touch" if z == 0 else "side"
            else:
                kind = "face" if z == 0 else "overlap"
            expected[f"b{j}", f"b{i}"] = kind, z * 1000
        code.append(f"place b{i} bar %d %d %d" % start)
        blocks.append(start)
    source.write_text("\n".join(code))
    actual = {(r["first"], r["second"]): (r["contact"], microns(r["z_span_mm"]))
              for r in rows("clash", source, expected=4)}
    assert actual == expected
    print(f"Matched {len(actual)} contacts among 1770 pairs of solids")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as folder:
        work = Path(folder)
        source = "examples/indicator.riv"
        objects = compare(work, source, "angle=-164.7")
        assert len(objects) == 5
        assert [p["contact"] for p in rows("clash", source)] == ["face"] * 3
        print("Matched five transformed shells in OBJ and STL")
        contacts(work)
