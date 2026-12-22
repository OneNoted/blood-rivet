import math
import random
import struct
import tempfile
from pathlib import Path

from geometry import closed, cross, difference, read_stl
from proof import run


facet = struct.Struct("<12fH")


def records(data):
    count, = struct.unpack_from("<I", data, 80)
    assert 84 + facet.size * count == len(data)
    for row in facet.iter_unpack(data[84:]):
        assert row[-1] == 0
        a, b, c = [tuple(round(x * 1000) for x in row[i:i+3]) for i in (3, 6, 9)]
        n = cross(difference(b, a), difference(c, a))
        assert math.dist(row[:3], [x / math.hypot(*n) for x in n]) < 1e-7
        yield a, b, c


def boundary(faces):
    return {(a, b) for f in faces if len({v[2] for v in f}) > 1
            for a, b in zip(f, f[1:] + f[:1], strict=True) if a[2] == b[2]}


def damage(data):
    raw = bytearray(data)
    raw[:5] = b"solid"
    rng = random.Random(1347)
    flipped = 0
    for start in range(84, len(raw), facet.size):
        if rng.randrange(3) != 0:
            b = start + 24
            raw[b:b+24] = raw[b+12:b+24] + raw[b:b+12]
            flipped += 1
    return raw, flipped


def check(directory, name, holes):
    root = directory / name
    root.mkdir()
    ascii_stl, binary, mixed, repaired, rebuilt, model = [
        root / filename for filename in ("clean.stl", "binary.stl", "mixed.stl", "fixed.stl", "rebuilt.stl", "model.riv")]
    run("stl", f"examples/{name}.riv", ascii_stl)
    run("bstl", f"examples/{name}.riv", binary)
    original = read_stl(ascii_stl)
    data = binary.read_bytes()
    assert list(records(data)) == original
    vertices, volume = closed(original, 2 - 2 * holes)
    for path in (ascii_stl, binary):
        report = run("inspect", path)
        assert f"vertices={len(vertices)} triangles={len(original)} shells=1 handles={holes}" in report
        assert abs(float(report.split("signed_mm3=")[1]) - volume / 6e9) < 1e-6
    wrong, count = damage(data)
    mixed.write_bytes(wrong)
    run("inspect", mixed, expected=2)
    assert f"flipped={count} " in run("orient", mixed, repaired)
    assert repaired.read_bytes() == ascii_stl.read_bytes()
    run("recover", mixed, model)
    run("stl", model, rebuilt)
    result = read_stl(rebuilt)
    assert closed(result, 2 - 2 * holes) == (vertices, volume)
    assert boundary(result) == boundary(original)
    print(f"{name} verified {len(original)} triangles, repaired {count}, recovered {holes} holes")
    mixed.write_bytes(data[:-1])
    run("orient", mixed, root / "bad.stl", expected=2)
    assert not (root / "bad.stl").exists()
    mixed.write_bytes(data[:96] + struct.pack("<f", float("nan")) + data[100:])
    run("recover", mixed, root / "bad.riv", expected=2)
    assert not (root / "bad.riv").exists()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as work:
        for name, holes in (("fork", 0), ("flange", 5), ("adjuster", 2)):
            check(Path(work), name, holes)
