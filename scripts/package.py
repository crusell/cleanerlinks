"""Build reproducible extension source archives using only Python's standard library."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile, ZipInfo

output = Path("downloads")
output.mkdir(exist_ok=True)
checksums = []
for browser in ("Chromium", "Safari"):
    name = "CleanerLinks-" + browser
    archive = output / (name + ".zip")
    with ZipFile(archive, "w") as bundle:
        for filename in ("manifest.json", "popup.html", "popup.js", "README.md", "LICENSE"):
            source = Path(filename) if filename == "LICENSE" else Path("extension", filename)
            item = ZipInfo(name + "/" + filename)
            item.external_attr = 0o100644 << 16
            bundle.writestr(item, source.read_bytes())
    checksums.append(sha256(archive.read_bytes()).hexdigest() + "  " + archive.name)
(output / "SHA256SUMS").write_text("\n".join(checksums) + "\n")
