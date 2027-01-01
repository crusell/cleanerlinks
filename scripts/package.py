"""Build reproducible extension source archives using only Python's standard library."""
from hashlib import sha256
import sys
from pathlib import Path
from zipfile import ZipFile, ZipInfo

output = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("downloads")
output.mkdir(exist_ok=True)
checksums = []
for browser in ("Chromium", "Safari"):
    name = "CleanerLinks-" + browser
    archive = output / (name + ".zip")
    with ZipFile(archive, "w") as bundle:
        folder = "extension" if browser == "Chromium" else "safari"
        files = ["manifest.json", "popup.html", "popup.js", "README.md", "LICENSE"]
        files.extend(f"icon-{size}.png" for size in (16, 24, 32, 48, 128))
        files.append("client.js" if browser == "Safari" else "updates.js")
        files.extend(["options.html", "options.js", "style.css", "shorten.js"])
        for filename in files:
            source = Path(filename) if filename == "LICENSE" else Path(folder, filename)
            item = ZipInfo(name + "/" + filename)
            item.external_attr = 0o100644 << 16
            bundle.writestr(item, source.read_bytes())
    checksums.append(sha256(archive.read_bytes()).hexdigest() + "  " + archive.name)
(output / "SHA256SUMS").write_text("\n".join(checksums) + "\n")
