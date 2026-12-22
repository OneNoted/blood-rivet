import csv
import re
import subprocess
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path

from geometry import microns, read_stl


def svg_paths(path):
    root = ET.parse(path).getroot()
    vb = list(map(microns, root.attrib["viewBox"].split()))
    assert [microns(root.attrib[k].removesuffix("mm")) for k in ("width", "height")] == vb[2:]
    rings = []
    for element in root.findall(".//{*}path"):
        data = element.attrib["d"]
        assert data.startswith("M") and data.endswith("Z")
        sequence = re.findall(r"[ML](-?\d+\.\d+) (-?\d+\.\d+)", data)
        points = [(microns(x), -microns(y)) for x, y in sequence]
        assert len(points) >= 3
        area = sum(x * v - y * u for (x, y), (u, v) in zip(points, points[1:] + points[:1], strict=True))
        assert (area > 0) == (element.attrib["id"] == "outline")
        rings.append(points)
    x, y = zip(*rings[-1], strict=True)
    assert vb == [min(x) - 500, -max(y) - 500, max(x) - min(x) + 1000, max(y) - min(y) + 1000]
    return rings


def dxf_paths(path):
    lines = path.read_text().splitlines()
    tags = list(zip(map(int, lines[::2]), lines[1::2], strict=True))
    units = tags.index((9, "$INSUNITS"))
    assert tags[units + 1] == (70, "4")
    assert tags[-1] == (0, "EOF")
    paths = []
    for i, tag in enumerate(tags):
        if tag == (0, "POLYLINE"):
            assert tags[i + 6] == (70, "1")
            layer = tags[i + 1][1]
            paths.append([])
        elif tag == (0, "VERTEX"):
            assert tags[i + 1] == (8, layer)
            assert tags[i + 2][0] == 10 and tags[i + 3][0] == 20
            paths[-1].append((microns(tags[i + 2][1]), microns(tags[i + 3][1])))
    assert layer == "OUTER"
    return paths


def contours(folder, run):
    for name in ("adjuster", "flange", "hex", "fork"):
        source = f"examples/{name}.riv"
        cut = folder / f"{name}.svg"
        dxf = cut.with_suffix(".dxf")
        mesh = cut.with_suffix(".stl")
        run("cut", source, cut)
        run("dxf", source, dxf)
        run("stl", source, mesh)
        rings = svg_paths(cut)
        assert rings == dxf_paths(dxf)
        edges = set()
        for a, b, c in read_stl(mesh):
            if a[2] == b[2] == c[2]:
                continue
            for u, v in ((a, b), (b, c), (c, a)):
                if u[2] == v[2] == 0:
                    edges.add((u[:2], v[:2]))
        assert edges == {(a, b) for r in rings for a, b in zip(r, r[1:] + r[:1], strict=True)}
    print("Matched all DXF and SVG paths to oriented wall edges on four STL solids")


def check_sheet(folder, run):
    source = "examples/flange.riv"
    sheet = folder / "draft.svg"
    run("draw", source, sheet)
    root = ET.parse(sheet).getroot()
    assert root.attrib["width"] == "297mm" and root.attrib["height"] == "210mm"
    material = list(csv.DictReader(run("section", source, "y", "0").splitlines()))
    assert [float(row["length_mm"]) for row in material] == [7.8, 11.8, 11.8, 7.8]
    rects = root.findall(".//{*}g[@id='section']/{*}rect")
    for row, rect in zip(material, rects, strict=True):
        assert microns(rect.attrib["x"]) == 108000 + microns(row["start_mm"])
        assert microns(rect.attrib["width"]) == microns(row["length_mm"])
        assert microns(rect.attrib["height"]) == microns(row["thickness_mm"])
    pdf = sheet.with_suffix(".pdf")
    subprocess.run(["rsvg-convert", "-f", "pdf", sheet, "-o", pdf], check=True)
    subprocess.run(["qpdf", "--check", pdf], check=True, stdout=subprocess.DEVNULL)
    doc = ET.fromstring(subprocess.check_output(["pdftotext", "-bbox", pdf, "-"]))
    page, = doc.findall(".//{*}page")
    for key, mm in (("width", 297), ("height", 210)):
        assert abs(float(page.attrib[key]) / 72 * 25.4 - mm) < 0.01
    words = list(page.iterfind(".//{*}word"))
    assert {"1:1", "76.000", "5.000", "flange"} <= {w.text for w in words}
    for word in words:
        assert 22 < float(word.attrib["xMin"]) < float(word.attrib["xMax"]) < 820
        assert 22 < float(word.attrib["yMin"]) < float(word.attrib["yMax"]) < 573
    print("Verified sheet scale, annotation bounds and section positions after vector PDF conversion")


if __name__ == "__main__":
    from proof import run

    with tempfile.TemporaryDirectory() as work:
        check_sheet(Path(work), run)
