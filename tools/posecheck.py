import subprocess
import tempfile
from pathlib import Path

from proof import run


def check(folder, name):
    source = Path("examples") / f"{name}.riv"
    root = folder / name
    scene, obj, draft, edited, rebuilt = [root.with_suffix(ext) for ext in
                                         (".json", ".obj", ".riv", ".edited.obj", ".rebuilt.obj")]
    run("scene", source, scene)
    run("obj", source, obj)
    script = Path("viewer/model.js").read_text() + "\n" + Path("tools/posecheck.cjs").read_text()
    subprocess.run(["node", "-", scene, source, obj, draft, edited], input=script, text=True, check=True)
    run("obj", draft, rebuilt)
    assert edited.read_bytes() == rebuilt.read_bytes()
    print(f"Matched {name} before editing and after saving, undoing, redoing and rebuilding the model")


def ram(folder):
    source = "examples/ram.riv"
    scene, track, edited, obj, rebuilt = [folder / f"ram.{suffix}" for suffix in
                                           ("json", "csv", "riv", "obj", "rebuilt.obj")]
    run("scene", source, scene)
    track.write_text(run("track", source, "turn", "120", "rod", "mid"))
    script = Path("viewer/model.js").read_text() + "\n" + Path("tools/closure.cjs").read_text()
    subprocess.run(["node", "-", scene, source, track, edited, obj], input=script, text=True, check=True)
    run("obj", edited, rebuilt)
    assert obj.read_bytes() == rebuilt.read_bytes()


if __name__ == "__main__":
    paths = ["viewer/model.js", "viewer/render.js", "viewer/overlay.js", "tools/rastercheck.cjs"]
    subprocess.run(["node", "-"], input="\n".join(Path(p).read_text() for p in paths), text=True, check=True)
    with tempfile.TemporaryDirectory() as work:
        for name in ("fork", "indicator", "arm", "reducer"):
            check(Path(work), name)
        ram(Path(work))
