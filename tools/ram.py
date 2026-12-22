import math
import re
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path

from assembly import rows
from proof import run


source = "examples/ram.riv"


def measure(offset, radius):
    records = rows("stroke", source, "turn", "360", f"guideOffset={offset}", f"eccentric={radius}")
    assert len(records) == 722
    for degree in range(361):
        shoe, rod = records[2 * degree:2 * degree + 2]
        theta = math.radians(degree)
        x, y = radius * math.cos(theta), radius * math.sin(theta)
        projection = math.sqrt(72 ** 2 - (offset - y) ** 2)
        travel = float(shoe["travel_mm"])
        assert abs(travel - x - projection) < 0.0012
        assert abs(float(shoe["lower_margin_mm"]) - (travel - 52)) < 1e-8
        assert abs(float(shoe["upper_margin_mm"]) - (91 - travel)) < 1e-8
        phi = math.degrees(math.asin((offset - y) / 72))
        assert abs(float(rod["orientation_deg"]) - phi) < 0.0012
        assert abs(float(shoe["pressure_deg"]) - abs(phi)) < 0.0006
        assert float(rod["residual_um"]) < 2 and float(shoe["residual_um"]) < 0.501
    print(f"Matched 361 crank positions at {offset} mm guide offset and {radius} mm throw")
    return records[::2]


def charts(folder, expected):
    target = folder / "chart.svg"
    run("diagram", source, target, "turn", "360", "carriage")
    plots = [el.attrib["d"] for el in ET.parse(target).iterfind(".//{*}path")
             if el.attrib.get("stroke-width") == ".6"]
    assert len(plots) == 2
    for i, d in enumerate(plots):
        points = re.findall(r"[ML]([\d.]+) ([\d.]+)", d)
        for row, (x, y) in zip(expected, points, strict=True):
            assert abs(float(x) - (34 + 160 * float(row["angle_deg"]) / 360)) < 0.00051
            travel = 42 + (91 - float(row["travel_mm"])) * 54 / 39
            angle = 118 + (15 - float(row["pressure_deg"])) * 54 / 15
            assert abs(float(y) - (travel, angle)[i]) < 0.0025
    print("Matched the A4 travel and pressure plots to all 722 chart ordinates")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as work:
        charts(Path(work), measure(0, 18))
        measure(-4, 17)
        measure(2.5, 15.75)
        hits = rows("sweep", source, "turn", "72")
        assert {int(r["frame"]) for r in hits} == set(range(73))
        assert all(r["contact"] in {"face", "side"} for r in hits)
        run("stroke", source, "turn", "72", "eccentric=19", "centers=72.1", expected=2)
        gap = rows("gap", source, "carriage", "anvil", "turn=0")
        assert gap[0]["gap_mm"] == "4.000000"
        print("Verified 73 poses without interpenetration, full-extension clearance and stop rejection")
