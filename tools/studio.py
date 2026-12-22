import base64
import re
import subprocess
import tempfile
from pathlib import Path

from assembly import rows
from proof import run


def inspect(page, width, height):
    with tempfile.TemporaryDirectory() as profile:
        result = subprocess.run([
            "chromium", "--headless", "--disable-background-networking", "--no-first-run",
            "--disable-default-apps", "--disable-sync", "--disable-extensions", "--disable-gpu",
            f"--user-data-dir={profile}", f"--window-size={width},{height}",
            "--virtual-time-budget=1200", "--dump-dom", page.as_uri()
        ], capture_output=True, text=True, timeout=30, check=True)
    capture = re.search('<pre id="verification">(.*?)</pre>', result.stdout, re.S)
    assert capture, result.stderr[-350:]
    text = capture.group(1)
    assert not text.startswith("FAILED"), text
    return base64.b64decode(text, validate=True).decode()


def check(folder, name, size, *args):
    source = folder / f"{name}.riv"
    original = Path("examples", f"{name}.riv").read_text()
    inert = "require 1 == 1 </script><script>window.executed=true</script> π\n"
    source.write_text(inert + original)
    page = folder / f"{name}.html"
    run("view", source, page, *args)
    template = page.read_text()
    assert inert not in template
    assert "https://" not in template
    script = Path("tools/interactions.js").read_text()
    page.write_text(template.replace("</body>", f"<script>{script}</script></body>"))
    draft = inspect(page, *size)
    assert draft.startswith(inert)
    reopened = folder / f"{name}-edited.riv"
    reopened.write_text(draft)
    placements = rows("placements", reopened)
    assert placements[0]["x_mm"] == "22.123"
    if name == "arm":
        assert placements[1]["angle_deg"] == "50.000"
        assert "param stock 5.000" in draft
    print(f"Checked {name} offline at {size[0]} × {size[1]} and reloaded the edited drawing")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as work:
        root = Path(work)
        check(root, "arm", (1280, 800), "--trail=swing:90:tool:pen", "stock=5", "lowerStop=-90")
        check(root, "indicator", (390, 790))
        check(root, "reducer", (1440, 900))
        check(root, "ram", (1280, 800), "--trail=turn:12:rod:mid", "--gauge=carriage:anvil:5")
