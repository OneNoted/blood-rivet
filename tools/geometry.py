from collections import Counter
from decimal import Decimal
from math import dist, hypot


def difference(a, b):
    return tuple(x - y for x, y in zip(a, b, strict=True))


def cross(a, b):
    x, y, z = a
    u, v, w = b
    return y * w - z * v, z * u - x * w, x * v - y * u


def dot(a, b):
    return sum(x * y for x, y in zip(a, b, strict=True))


def microns(value):
    scaled = Decimal(value) * 1000
    assert int(scaled) == scaled
    return int(scaled)


def read_stl(path):
    lines = iter(path.read_text().splitlines())
    assert next(lines).startswith("solid ")
    triangles = []
    for line in lines:
        if line.startswith("endsolid "):
            assert not list(lines)
            return triangles
        fields = line.split()
        assert fields[:2] == ["facet", "normal"]
        unit = tuple(map(float, fields[2:]))
        assert next(lines).strip() == "outer loop"
        points = []
        for _ in range(3):
            prefix, *xyz = next(lines).split()
            assert prefix == "vertex" and len(xyz) == 3
            points.append(tuple(map(microns, xyz)))
        a, b, c = points
        n = cross(difference(b, a), difference(c, a))
        assert hypot(*n) > 0
        assert dist(unit, tuple(x / hypot(*n) for x in n)) < 1e-9
        assert next(lines).strip() == "endloop"
        assert next(lines).strip() == "endfacet"
        triangles.append((a, b, c))
    raise AssertionError("missing solid terminator")


def closed(triangles, euler=2):
    directed = Counter()
    vertices = set()
    volume6 = 0
    for a, b, c in triangles:
        vertices.update([a, b, c])
        directed.update([(a, b), (b, c), (c, a)])
        volume6 += dot(a, cross(b, c))
    assert volume6 > 0
    for (a, b), n in directed.items():
        assert n == directed[b, a] == 1, (a, b, n)
    assert len(vertices) - len(directed) // 2 + len(triangles) == euler
    return vertices, volume6
