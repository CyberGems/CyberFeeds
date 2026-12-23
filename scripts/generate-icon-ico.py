#!/usr/bin/env python3
"""Regenerate resources/icon.ico from a high-resolution PNG master.

Usage (from the repository root):
    python scripts/generate-icon-ico.py [source-png]

Defaults to ../_Branding/png/cyberfeeds.png when no argument is given.
Embeds 16, 20, 24, 32, 40, 48, 64, 96 and 128 px as uncompressed 32-bit BGRA
DIB frames (for GDI+ tray icons and window chrome at 100-175% DPI scaling) and
256 px as PNG.
"""

import io
import os
import struct
import sys

from PIL import Image

DIB_SIZES = [16, 20, 24, 32, 40, 48, 64, 96, 128]
PNG_SIZE = 256
DEFAULT_SOURCE = os.path.join("..", "_Branding", "png", "cyberfeeds.png")
DESTINATION = os.path.join("resources", "icon.ico")


def dib_frame(image: Image.Image, size: int) -> bytes:
    """32-bit BGRA DIB frame with a 1-bit AND mask, as GDI+ expects."""
    frame = image.resize((size, size), Image.Resampling.LANCZOS)
    pixels = frame.load()

    header = struct.pack(
        "<IiiHHIIiiII", 40, size, size * 2, 1, 32, 0, 0, 0, 0, 0, 0
    )
    rows = []
    for y in range(size - 1, -1, -1):  # bottom-up
        row = bytearray()
        for x in range(size):
            r, g, b, a = pixels[x, y]
            row += bytes((b, g, r, a))
        rows.append(bytes(row))

    mask_stride = ((size + 31) // 32) * 4
    mask = bytearray()
    for y in range(size - 1, -1, -1):
        row = bytearray(mask_stride)
        for x in range(size):
            if pixels[x, y][3] == 0:
                row[x // 8] |= 1 << (7 - (x % 8))
        mask.extend(row)
    return header + b"".join(rows) + bytes(mask)


def png_frame(image: Image.Image, size: int) -> bytes:
    buffer = io.BytesIO()
    image.resize((size, size), Image.Resampling.LANCZOS).save(buffer, format="PNG")
    return buffer.getvalue()


def build_ico(image: Image.Image) -> bytes:
    frames = [(size, dib_frame(image, size)) for size in DIB_SIZES]
    frames.append((PNG_SIZE, png_frame(image, PNG_SIZE)))

    out = bytearray(struct.pack("<HHH", 0, 1, len(frames)))
    offset = 6 + 16 * len(frames)
    for size, data in frames:
        dimension = 0 if size == 256 else size
        out += struct.pack(
            "<BBBBHHII", dimension, dimension, 0, 0, 1, 32, len(data), offset
        )
        offset += len(data)
    for _, data in frames:
        out += data
    return bytes(out)


def main() -> int:
    source = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_SOURCE
    if not os.path.exists(source):
        print(f"missing source: {source}")
        return 1
    with Image.open(source) as image:
        data = build_ico(image.convert("RGBA"))
    with open(DESTINATION, "wb") as file:
        file.write(data)
    print(f"wrote {DESTINATION} ({len(data)} bytes, {len(DIB_SIZES) + 1} frames)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
