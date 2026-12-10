#!/usr/bin/env python3
"""裁切受稽人員（阿發、阿花）與三位稽核員的人物圖。
用法：python3 audit-game/tools/make_cast.py <受稽男> <受稽女> <好先生> <大魔王> <公正阿直>
輸出：audit-game/assets/img/<id>_face.webp（頭像）、<id>_full.webp（全身）
"""
import os, sys
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "img")
SPEC = [  # id, 頭像裁切框, 全身裁切框
    ("fa", (385, 170, 1135, 920), (250, 150, 1330, 1760)),
    ("hua", (400, 130, 1180, 910), (200, 110, 1300, 1790)),
    ("nice", (310, 250, 1190, 1130), (120, 250, 1400, 1700)),
    ("devil", (300, 290, 1200, 1190), (230, 300, 1300, 1700)),
    ("fair", (310, 260, 1210, 1160), (150, 260, 1300, 1700)),
]
for (cid, face, full), src in zip(SPEC, sys.argv[1:6]):
    im = Image.open(src).convert("RGB")
    f = im.crop(face); f.thumbnail((360, 360), Image.LANCZOS); f.save(os.path.join(OUT, cid + "_face.webp"), quality=84)
    b = im.crop(full); b.thumbnail((520, 620), Image.LANCZOS); b.save(os.path.join(OUT, cid + "_full.webp"), quality=84)
print("ok")
