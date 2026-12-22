import subprocess
import tempfile
import xml.etree.ElementTree as ET
from collections import Counter
from decimal import Decimal
from fractions import Fraction
from pathlib import Path

from assembly import read_obj, rows
from geometry import microns
from proof import run


def sections(mesh, axis, offset):
    coord = "xy".index(axis)
    result = []
    for name, triangles in mesh.items():
        edges = Counter()
        z = {point[2] for face in triangles for point in face}
        assert len(z) == 2
        for face in triangles:
            if all(p[2] == max(z) for p in face):
                for a, b in zip(face, face[1:] + face[:1], strict=True):
                    edges[tuple(sorted((a, b)))] += 1
        hits = []
        for (a, b), count in edges.items():
            va, vb = a[coord], b[coord]
            if count == 2 or not (min(va, vb) < offset < max(va, vb)):
                continue
            ratio = Fraction(offset - va, vb - va)
            hits.append(a[1 - coord] * (1 - ratio) + b[1 - coord] * ratio)
        hits.sort()
        for start, end in zip(hits[::2], hits[1::2], strict=True):
            result.append((name, start, end, min(z), max(z)))
    return result


def compare_sheet(work, name, axis, offset):
    source = f"examples/{name}.riv"
    stem = work / f"{name}-{axis}"
    obj = stem.with_suffix(".obj")
    svg = stem.with_suffix(".svg")
    run("obj", source, obj)
    run("plate", source, svg, axis, offset)
    root = ET.parse(svg).getroot()
    data = rows("slice", source, axis, offset)
    mesh = read_obj(obj)
    rectangles = root.findall(".//{*}rect[@data-slab]")
    expected = sections(mesh, axis, microns(offset))
    points = {p for triangles in mesh.values() for tri in triangles for p in tri}
    horizontal = [p["yx".index(axis)] for p in points]
    vertical = [p[2] for p in points]
    mid = (max(horizontal) + min(horizontal)) // 2
    elevation = (max(vertical) + min(vertical)) // 2
    assert any(node.text == "1:1" for node in root.findall(".//{*}text"))
    assert expected
    for target, row, rect in zip(expected, data, rectangles, strict=True):
        body, start, end, low, high = target
        assert body == row["instance"] == rect.attrib["data-slab"]
        for key, value in zip(("start", "end", "bottom", "top"), target[1:], strict=True):
            assert abs(Fraction(row[key + "_mm"]) * 1000 - value) <= Fraction(1, 2000)
        x, y, w, h = [microns(rect.attrib[key]) for key in ("x", "y", "width", "height")]
        assert abs(x - 108000 - start + mid) <= 1
        assert abs(w - end + start) <= 1
        assert y == 165000 + elevation - high and h == high - low
    pdf = stem.with_suffix(".pdf")
    subprocess.run(["rsvg-convert", "-f", "pdf", svg, "-o", pdf], check=True)
    subprocess.run(["qpdf", "--check", pdf], check=True, stdout=subprocess.DEVNULL)
    words = ET.fromstring(subprocess.check_output(["pdftotext", "-bbox", pdf, "-"]))
    text = {node.text for node in words.findall(".//{*}word")}
    assert set(mesh) <= text
    assert {"01", "PLAN", "A-A", "1:1", "overlaps", "0"} <= text
    print(f"Matched {len(rectangles)} {name} spans in the {axis} section to OBJ and print coordinates")


def check_gaps(work):
    source = work / "squares.riv"
    source.write_text("param x 0\nparam z 0\npart pad\ncircle 0 0 5 4\nbore 0 0 4 4\nextrude 1\n"
                      "part pin\ncircle 0 0 1 4\nextrude 1\nplace base pad 0 0 0\nplace key pin x 0 z")
    for x, z in [(0, 0), (1, 2), (2, -3), (2.999, 0), (3, 0), (4, 0), (6.2, 1.1)]:
        expected = 4 if x == 4 else 0
        row, = rows("gap", source, "base", "key", f"x={x}", f"z={z}", expected=expected)
        dx = Decimal(str(x))
        planar2 = (3 - dx)**2 / 2 if dx < 3 else max(Decimal(0), dx - 6)**2
        axial = max(0, abs(Decimal(str(z))) - 1)
        assert abs(Decimal(row["gap_mm"]) - (planar2 + axial**2).sqrt()) <= Decimal("0.0000005")
    print("Matched seven bore and exterior clearances to analytic separation")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as folder:
        work = Path(folder)
        compare_sheet(work, "indicator", "x", "0.127")
        compare_sheet(work, "indicator", "y", "-0.129")
        compare_sheet(work, "arm", "x", "0.213")
        check_gaps(work)
