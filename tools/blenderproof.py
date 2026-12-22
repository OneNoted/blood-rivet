import subprocess
import tempfile
from pathlib import Path

from proof import run


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as work:
        for name in ("fork", "flange", "adjuster"):
            run("stl", f"examples/{name}.riv", Path(work) / f"{name}.stl")
        run("obj", "examples/indicator.riv", Path(work) / "indicator.obj")
        subprocess.run(["blender", "--background", "--factory-startup", "--threads", "1",
                        "--python-exit-code", "1", "--python", "tools/read_mesh.py", "--", work], check=True)
        pair = Path(work) / "pair.stl"
        model = Path(work) / "pair.riv"
        assert "shells=2 handles=0" in run("inspect", pair)
        assert "recovered=2" in run("recover", pair, model)
        report = run("check", model)
        assert "volume_mm3=96." in report
        assert "low_mm=(-28.000 -44.000 -5.000) high_mm=(23.000 9.000 7.000)" in report
        print("Recovered editable extrusions from a Blender cylinder and block")
