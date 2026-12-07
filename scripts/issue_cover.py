"""Register the cover of an issue from a local image, EPUB, or PDF."""
import argparse
import hashlib
import io
import json
import posixpath
import subprocess
import tempfile
import zipfile
from pathlib import Path
from urllib.parse import unquote
from xml.etree import ElementTree as ET

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
INDEX = ROOT / "src/issue-covers.json"
IMAGES = ROOT / "public/covers"


def epub_cover(source):
    with zipfile.ZipFile(source) as book:
        container = ET.fromstring(book.read("META-INF/container.xml"))
        opf = container.find(".//{*}rootfile").attrib["full-path"]
        package = ET.fromstring(book.read(opf))
        items = package.findall(".//{*}manifest/{*}item")
        cover_ids = {m.get("content") for m in package.findall(".//{*}meta") if m.get("name") == "cover"}
        for item in items:
            if "cover-image" in item.get("properties", "").split() or item.get("id") in cover_ids:
                path = posixpath.normpath(posixpath.join(posixpath.dirname(opf), unquote(item.attrib["href"])))
                return book.read(path)
    raise ValueError(f"No declared cover in {source}")


def source_image(source, page=1):
    if source.suffix.lower() == ".epub":
        return epub_cover(source)
    if source.suffix.lower() == ".pdf":
        with tempfile.TemporaryDirectory() as tmp:
            output = Path(tmp) / "page"
            subprocess.run(["pdftoppm", "-f", str(page), "-l", str(page), "-scale-to", "850",
                            "-singlefile", "-png", str(source), str(output)], check=True)
            return output.with_suffix(".png").read_bytes()
    return source.read_bytes()


def thumbnail(data):
    with Image.open(io.BytesIO(data)) as original:
        img = ImageOps.exif_transpose(original).convert("RGBA")
        img.thumbnail((420, 560), Image.Resampling.LANCZOS)
        opaque = Image.new("RGB", img.size, "white")
        opaque.paste(img, mask=img.getchannel("A"))
        output = io.BytesIO()
        opaque.save(output, format="WEBP", quality=82, method=4)
    data = output.getvalue()
    stem = hashlib.sha256(data).hexdigest()[:20]
    IMAGES.mkdir(exist_ok=True)
    path = IMAGES / (stem + ".webp")
    if not path.exists():
        path.write_bytes(data)
    return stem


def save(index):
    INDEX.write_text(json.dumps(index, ensure_ascii=False, sort_keys=True, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("issue", help="Issue ID from public/catalog.json")
    parser.add_argument("file", type=Path, help="A verified cover, local EPUB, or PDF")
    parser.add_argument("--page", type=int, default=1, help="Page containing the cover in a PDF")
    args = parser.parse_args()
    catalog = json.loads((ROOT / "public/catalog.json").read_text())
    if args.issue not in {issue["id"] for issue in catalog["issues"]}:
        parser.error("Unknown issue ID")
    if args.page < 1:
        parser.error("PDF page numbers start at 1")
    index = json.loads(INDEX.read_text())
    index["images"][args.issue] = thumbnail(source_image(args.file, args.page))
    save(index)
