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
