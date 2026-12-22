import subprocess
import tempfile
from pathlib import Path

from proof import run


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as work:
        path = Path(work) / "fork.stl"
        run("stl", "examples/fork.riv", path)
        subprocess.run(["blender", "--background", "--factory-startup", "--threads", "1",
                        "--python-exit-code", "1", "--python", "tools/read_mesh.py", "--", path], check=True)
