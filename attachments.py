import asyncio
import io
import os
import re
import zipfile
from pathlib import Path
from xml.etree import ElementTree

from pypdf import PdfReader

LIMIT = 64 * 1024 * 1024


async def recognize(data):
    from winrt.windows.graphics.imaging import BitmapDecoder
    from winrt.windows.media.ocr import OcrEngine
    from winrt.windows.storage.streams import DataWriter, InMemoryRandomAccessStream

    stream = InMemoryRandomAccessStream()
    writer = DataWriter(stream)
    writer.write_bytes(data)
    await writer.store_async()
    writer.detach_stream()
    stream.seek(0)
    decoder = await BitmapDecoder.create_async(stream)
    bitmap = await decoder.get_software_bitmap_async()
    engine = OcrEngine.try_create_from_user_profile_languages()
    result = await engine.recognize_async(bitmap)
    return "\n".join(
        re.sub(r"(?<=[一-龥]) +(?=[一-龥])", "", line.text) for line in result.lines
    )


def extract(name, data):
    ext = Path(name).suffix.lower()
    if ext in {".png", ".jpg", ".jpeg", ".bmp"} and os.name == "nt":
        return asyncio.run(recognize(data))
    if ext == ".pdf":
        reader = PdfReader(io.BytesIO(data))
        return "\n".join(p.extract_text() or "" for p in reader.pages)
    if ext in {".docx", ".pptx"}:
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            parts = [
                n
                for n in z.namelist()
                if re.fullmatch(r"word/document.xml|ppt/slides/slide\d+\.xml", n)
            ]
            if sum(z.getinfo(n).file_size for n in parts) > LIMIT:
                return ""
            lines = []
            for n in sorted(parts, key=lambda n: int(re.sub(r"\D", "", n) or 0)):
                for el in ElementTree.fromstring(z.read(n)).iter():
                    if el.tag.endswith("}p"):
                        lines.append(
                            "".join(
                                node.text or ""
                                for node in el.iter()
                                if node.tag.endswith("}t")
                            )
                        )
            return "\n".join(lines)
    if (
        ext
        in ".txt .py .java .c .cpp .v .md .csv .json .jsonl .sql .js .ts .html .yaml .log .h".split()
    ):
        try:
            return data.decode("utf-8-sig")
        except UnicodeDecodeError:
            return data.decode("gb18030", errors="replace")
    return ""


def index(name, data):
    try:
        return extract(name, data)[:500000]
    except Exception:
        # Keep the original even when the document is encrypted or OCR is unavailable.
        return ""
