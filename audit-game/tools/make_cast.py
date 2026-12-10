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
# 稽核員與受稽人員頭像另存一份內嵌版（報告簽章欄用，下載或列印的報告也能顯示）
import base64, io, json
faces = {}
for cid in ("nice", "fair", "devil", "fa", "hua"):
    im = Image.open(os.path.join(OUT, cid + "_face.webp")).convert("RGB"); im.thumbnail((200, 200))
    buf = io.BytesIO(); im.save(buf, "JPEG", quality=82)
    faces[cid] = "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()
with open(os.path.join(os.path.dirname(OUT), "..", "js", "data", "cast.js"), "w", encoding="utf-8") as f:
    f.write("// 稽核員與受稽人員頭像（內嵌，供稽核報告簽章欄使用；下載或列印的報告也能顯示）\nAUDIT.faces = %s;\n" % json.dumps(faces))
print("ok")
