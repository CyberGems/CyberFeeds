#!/usr/bin/env python3
"""Apply the CyberGems dev overlay to a tray icon (PNG or multi-size ICO).

Usage: python make-dev-tray-icon.py <source> <destination>

The overlay is a small amber disc (#FFB74D) with an opaque dark halo (#0B1220)
in the top-left corner, centered at (0.19 * size, 0.19 * size), with halo radius
0.19 * size and dot radius 0.125 * size. Every frame gets the overlay at its own
size. ICO output keeps uncompressed 32-bit DIB frames and a PNG-compressed 256
frame when the source has one.
"""
import math
import os
import struct
import sys
import zlib

AMBER = (255, 183, 77)
HALO = (11, 18, 32)
CENTER_RATIO = 0.19
HALO_RADIUS_RATIO = 0.19
DOT_RADIUS_RATIO = 0.125


def read_png(data):
    assert data[:8] == b"\x89PNG\r\n\x1a\n", "not a PNG"
    pos = 8
    idat = b""
    w = h = bit = ctype = None
    while pos < len(data):
        ln = struct.unpack(">I", data[pos:pos + 4])[0]
        tag = data[pos + 4:pos + 8]
        chunk = data[pos + 8:pos + 8 + ln]
        pos += 12 + ln
        if tag == b"IHDR":
            w, h, bit, ctype = struct.unpack(">IIBB", chunk[:10])
        elif tag == b"IDAT":
            idat += chunk
        elif tag == b"IEND":
            break
    assert bit == 8, f"unsupported PNG bit depth {bit}"
    channels = {0: 1, 2: 3, 4: 2, 6: 4}[ctype]
    raw = zlib.decompress(idat)
    stride = w * channels
    out = bytearray(h * stride)
    prev = bytearray(stride)
    p = 0
    for y in range(h):
        f = raw[p]
        p += 1
        row = bytearray(raw[p:p + stride])
        p += stride
        for i in range(stride):
            a = row[i - channels] if i >= channels else 0
            b = prev[i]
            c = prev[i - channels] if i >= channels else 0
            if f == 1:
                row[i] = (row[i] + a) & 255
            elif f == 2:
                row[i] = (row[i] + b) & 255
            elif f == 3:
                row[i] = (row[i] + ((a + b) >> 1)) & 255
            elif f == 4:
                pp = a + b - c
                pa, pb, pc = abs(pp - a), abs(pp - b), abs(pp - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                row[i] = (row[i] + pr) & 255
            elif f != 0:
                raise ValueError(f"unsupported PNG filter {f}")
        out[y * stride:(y + 1) * stride] = row
        prev = row
    if channels == 4:
        return w, h, bytes(out)
    rgba = bytearray(w * h * 4)
    for i in range(w * h):
        if channels == 3:
            rgba[i * 4:i * 4 + 4] = out[i * 3:i * 3 + 3] + b"\xff"
        elif channels == 1:
            v = out[i]
            rgba[i * 4:i * 4 + 4] = bytes((v, v, v, 255))
        else:
            v = out[i * 2]
            rgba[i * 4:i * 4 + 4] = bytes((v, v, v, out[i * 2 + 1]))
    return w, h, bytes(rgba)


def read_dib(data):
    hdr = struct.unpack("<IiiHHIIiiII", data[:40])
    w, h, bpp, comp, colors = hdr[1], hdr[2], hdr[4], hdr[5], hdr[9]
    bottom_up = True  # ICO DIB height is 2 * image height and rows are bottom-up
    h = abs(h) // 2  # ICO DIB height includes the AND mask
    assert bpp in (24, 32), f"unsupported DIB depth {bpp}"
    row_bytes = ((w * bpp + 31) // 32) * 4
    rgba = bytearray(h * w * 4)
    for y in range(h):
        src_row = (h - 1 - y) if bottom_up else y
        off = 40 + colors * 4 + src_row * row_bytes
        row = data[off:off + row_bytes]
        dst = y * w * 4
        for x in range(w):
            s = x * (bpp // 8)
            b, g, r = row[s], row[s + 1], row[s + 2]
            a = row[s + 3] if bpp == 32 else 255
            rgba[dst + x * 4:dst + x * 4 + 4] = bytes((r, g, b, a))
    return w, h, bytes(rgba)


def read_ico(path):
    data = open(path, "rb").read()
    assert data[:4] == b"\x00\x00\x01\x00", "not an ICO"
    count = struct.unpack("<H", data[4:6])[0]
    frames = []
    for i in range(count):
        e = data[6 + i * 16:22 + i * 16]
        w, h = e[0] or 256, e[1] or 256
        size, off = struct.unpack("<II", e[8:16])
        chunk = data[off:off + size]
        compressed = chunk[:8] == b"\x89PNG\r\n\x1a\n"
        fw, fh, rgba = read_png(chunk) if compressed else read_dib(chunk)
        frames.append((fw, fh, rgba, compressed))
    return frames


def write_png(w, h, rgba):
    def chunk(tag, body):
        return (struct.pack(">I", len(body)) + tag + body
                + struct.pack(">I", zlib.crc32(tag + body) & 0xffffffff))
    raw = bytearray()
    for y in range(h):
        raw.append(0)
        raw += rgba[y * w * 4:(y + 1) * w * 4]
    return (b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(bytes(raw), 9))
            + chunk(b"IEND", b""))


def make_dib_frame(w, h, rgba):
    stride = w * 4
    dib = bytearray()
    dib += struct.pack("<IiiHHIIiiII", 40, w, h * 2, 1, 32, 0, stride * h, 0, 0, 0, 0)
    for y in reversed(range(h)):
        row = rgba[y * stride:(y + 1) * stride]
        for x in range(w):
            r, g, b, a = row[x * 4:x * 4 + 4]
            dib += bytes((b, g, r, a))
    dib += bytes((((w + 31) // 32) * 4) * h)
    return bytes(dib)


def write_ico(frames):
    entries, blobs = [], []
    offset = 6 + 16 * len(frames)
    for w, h, rgba, compressed in frames:
        blob = write_png(w, h, rgba) if compressed else make_dib_frame(w, h, rgba)
        blobs.append(blob)
        entries.append(struct.pack("<BBBBHHII", w if w < 256 else 0, h if h < 256 else 0,
                                   0, 0, 1, 32, len(blob), offset))
        offset += len(blob)
    return b"\x00\x00\x01\x00" + struct.pack("<H", len(frames)) + b"".join(entries) + b"".join(blobs)


def apply_badge(w, h, rgba):
    out = bytearray(rgba)
    cx, cy = w * CENTER_RATIO, h * CENTER_RATIO
    ro, ri = w * HALO_RADIUS_RATIO, w * DOT_RADIUS_RATIO
    min_x = max(0, int(cx - ro - 2))
    max_x = min(w, int(cx + ro + 3))
    min_y = max(0, int(cy - ro - 2))
    max_y = min(h, int(cy + ro + 3))
    for y in range(min_y, max_y):
        for x in range(min_x, max_x):
            d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
            if d <= ri:
                color, cov = AMBER, min(1.0, ri + 0.5 - d)
            elif d <= ro:
                color, cov = HALO, min(1.0, ro - d)
            else:
                continue
            a = int(255 * max(0.0, min(1.0, cov)))
            if a == 0:
                continue
            i = (y * w + x) * 4
            if a == 255:
                out[i:i + 4] = bytes(color) + b"\xff"
            else:
                for c in range(3):
                    out[i + c] = (color[c] * a + out[i + c] * (255 - a)) // 255
                out[i + 3] = max(out[i + 3], a)
    return bytes(out)


def main():
    if len(sys.argv) != 3:
        raise SystemExit("usage: make-dev-tray-icon.py <source> <destination>")
    src, dst = sys.argv[1], sys.argv[2]
    data = open(src, "rb").read()
    if data[:4] == b"\x00\x00\x01\x00":
        frames = read_ico(src)
        out = [(w, h, apply_badge(w, h, rgba), compressed)
               for w, h, rgba, compressed in frames]
        open(dst, "wb").write(write_ico(out))
        print(f"{dst}: {len(out)} ICO frames")
    else:
        w, h, rgba = read_png(data)
        open(dst, "wb").write(write_png(w, h, apply_badge(w, h, rgba)))
        print(f"{dst}: PNG {w}x{h}")


if __name__ == "__main__":
    main()
