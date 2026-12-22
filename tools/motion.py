import math
import tempfile
from pathlib import Path

from assembly import compare, rows


def polar(length, degrees):
    angle = math.radians(degrees)
    return complex(math.cos(angle), math.sin(angle)) * length


def check_trace(source, lower, intervals, reach, shoulder, elbow, wrist):
    data = rows("track", source, "swing", str(intervals), "tool", "pen",
                f"lowerStop={lower}", f"shoulder={shoulder}", f"elbow={elbow}",
                f"wrist={wrist}", f"reach={reach}")
    assert len(data) == intervals + 1
    for i, record in enumerate(data):
        angle = lower + (90 - lower) * i / intervals
        assert int(record["frame"]) == i
        assert abs(float(record["angle_deg"]) - angle) <= 0.000501
        theta = float(record["angle_deg"])
        tip = polar(reach, shoulder + theta)
        tip += polar(reach, shoulder + elbow - theta)
        tip += polar(22, shoulder + elbow + wrist)
        measured = complex(float(record["x_mm"]), float(record["y_mm"]))
        assert abs(measured - tip) < 0.00354
        assert float(record["z_mm"]) == 16
        assert float(record["orientation_deg"]) == shoulder + elbow + wrist


def check_sweep(source):
    nominal = rows("sweep", source, "swing", "70")
    assert len(nominal) == 71 * 3 and all(row["contact"] == "face" for row in nominal)
    other = rows("sweep", source, "swing", "90", "lowerStop=-90", expected=4)
    clashes = [(float(row["angle_deg"]), row["first"], row["second"]) for row in other
               if row["contact"] == "overlap"]
    pins = [theta for theta, a, b in clashes if a == "first" and b == "third"]
    expected = []
    for angle in range(-90, 91, 2):
        span = abs(polar(40, 25 + angle) + polar(40, 85 - angle))
        if span < 4:
            expected.append(angle)
    assert pins == expected == [-62, -60, -58]


if __name__ == "__main__":
    source = "examples/arm.riv"
    check_trace(source, -50, 140, 40, 25, 60, -45)
    check_trace(source, -35, 101, 57, -10, -70, 5)
    check_sweep(source)
    with tempfile.TemporaryDirectory() as folder:
        objects = compare(Path(folder), source, "swing=-23.75")
        assert len(objects) == 7
    print("Matched 243 pen coordinates to forward kinematics and confirmed the axle collision interval")
