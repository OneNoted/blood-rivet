import csv
import itertools
import math
import re
import tempfile
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

from drawing import dxf_paths, svg_paths
from geometry import microns
from proof import run


def translate(local, row):
    x, y = zip(*local[-1], strict=True)
    dx, dy = microns(row["left_mm"]), microns(row["bottom_mm"])
    if row["angle_deg"] == "0":
        return [[(dx + a - min(x), dy + b - min(y)) for a, b in ring] for ring in local]
    assert row["angle_deg"] == "90"
    return [[(dx + max(y) - b, dy + a - min(x)) for a, b in ring] for ring in local]


def loop_stats(contour):
    pairs = list(zip(contour, contour[1:] + contour[:1], strict=True))
    area = sum(x * v - y * u for (x, y), (u, v) in pairs) / 2
    distance = sum(math.dist(a, b) for a, b in pairs)
    return area, distance


def check_sheet(folder, source, index, rows, parts, args):
    width, height, gap, margin = map(microns, args[:4])
    assert len({(row["material"], row["stock_mm"]) for row in rows}) == 1
    bounds = []
    holes, outlines = [], []
    for row in rows:
        local = parts[row["part"]]
        *inside, outside = translate(local, row)
        x, y = zip(*outside, strict=True)
        assert margin <= min(x) < max(x) <= width - margin
        assert margin <= min(y) < max(y) <= height - margin
        assert max(x) - min(x) == microns(row["width_mm"])
        assert max(y) - min(y) == microns(row["height_mm"])
        bounds.append((min(x), min(y), max(x), max(y)))
        holes.extend(inside)
        outlines.append(outside)
    for (a, b, c, d), (e, f, g, h) in itertools.combinations(bounds, 2):
        assert max(e - c, f - d, a - g, b - h) >= gap
    expected = holes + outlines
    svg = folder / f"sheet{index}.svg"
    dxf = svg.with_suffix(".dxf")
    for path in (svg, dxf):
        run("sheet", source, path, index, *args)
    assert dxf_paths(dxf) == expected
    root = ET.parse(svg).getroot()
    assert list(map(microns, root.attrib["viewBox"].split())) == [0, -height, width, height]
    assert len({p.attrib["id"] for p in root.iterfind(".//{*}path")}) == len(expected)
    for el, ring in zip(root.iterfind(".//{*}path"), expected, strict=True):
        pairs = re.findall(r"[ML](-?\d+\.\d+) (-?\d+\.\d+)", el.attrib["d"])
        assert el.attrib["d"].endswith("Z") and [(microns(x), -microns(y)) for x, y in pairs] == ring
    area, length = map(sum, zip(*(loop_stats(ring) for ring in expected), strict=True))
    assert all(abs(area * 100 / (width * height) - float(r["sheet_use_pct"])) <= 0.005001 for r in rows)
    pick = folder / f"map{index}.svg"
    run("map", source, pick, index, *args)
    words = [node.text for node in ET.parse(pick).iterfind(".//{*}text")]
    assert f"{length / 1000:.3f} mm" in words
    assert f"{area / 1e6:.3f} mm²" in words
    return len(expected)


def check_run(work, name, sets, *options):
    source = f"examples/{name}.riv"
    folder = work / name
    folder.mkdir()
    args = [*options, f"--sets={sets}"]
    demand = {r["part"]: sets * int(r["quantity"]) for r in csv.DictReader(run("bom", source).splitlines())}
    plan = list(csv.DictReader(run("nest", source, *args).splitlines()))
    assert Counter(row["part"] for row in plan) == demand
    parts = {}
    for part, count in demand.items():
        assert sorted(int(row["copy"]) for row in plan if row["part"] == part) == list(range(1, count + 1))
        path = folder / f"{part}.svg"
        run("cut", source, path, f"--part={part}")
        parts[part] = svg_paths(path)
    sheets = {row["sheet"] for row in plan}
    count = 0
    for i in sorted(sheets, key=int):
        rows = [r for r in plan if r["sheet"] == i]
        count += check_sheet(folder, source, i, rows, parts, args)
    print(f"{name} verified {len(plan)} blanks, {len(sheets)} sheets, {count} oriented paths in both formats")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as work:
        check_run(Path(work), "reducer", 3, "270", "145", "2", "4")
        check_run(Path(work), "indicator", 2, "200", "120", "2.5", "2")
        check_run(Path(work), "fork", 8, "175", "160", "1.25", "2", "--grain")
