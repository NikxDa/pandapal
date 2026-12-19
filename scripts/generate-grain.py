"""Generate the transparent monochrome grain tile used by backgrounds.css."""

import random
import struct
import sys
import zlib
from pathlib import Path


def chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))


size = 160
randomizer = random.Random(72)
# Each scanline starts with PNG filter type zero, then 160 palette indices.
rows = b"".join(
    b"\x00" + bytes(randomizer.randrange(16) for _ in range(size))
    for _ in range(size)
)
header = struct.pack(">IIBBBBB", size, size, 8, 3, 0, 0, 0)
palette = bytes([0] * 24 + [255] * 24)
opacity = bytes(range(8)) + bytes(range(0, 40, 5))
output = Path(sys.argv[1] if len(sys.argv) > 1 else "public/grain.png")
output.parent.mkdir(parents=True, exist_ok=True)
output.write_bytes(
    b"\x89PNG\r\n\x1a\n"
    + chunk(b"IHDR", header)
    + chunk(b"PLTE", palette)
    + chunk(b"tRNS", opacity)
    + chunk(b"IDAT", zlib.compress(rows, 9))
    + chunk(b"IEND", b"")
)
print(output)
