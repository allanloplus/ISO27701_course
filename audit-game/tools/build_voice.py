#!/usr/bin/env python3
"""為稽核遊戲的台詞產生語音（Allan 台灣男聲、阿拉蕾年輕女聲），只補產生缺少的檔案。
用法：pip install edge-tts；python3 audit-game/tools/build_voice.py
輸出：audit-game/assets/voice/<key>.mp3 與 audit-game/js/data/voice.js（台詞雜湊→檔名）
"""
import asyncio, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.dirname(HERE)
OUT = os.path.join(GAME, "assets", "voice")
sys.path.insert(0, os.path.join(os.path.dirname(GAME), "tools"))
from build import VOICES, speakable  # 與課程影音共用聲音設定與念法規則


def say(text):
    t = speakable(text)
    t = re.sub(r"[「」『』【】]", "", t).replace("…", "，").replace("⚠", "")
    return t


async def main():
    lines = json.loads(subprocess.run(["node", os.path.join(HERE, "dump_lines.js")], capture_output=True, text=True, check=True).stdout)
    os.makedirs(OUT, exist_ok=True)
    import certifi
    certifi.where = lambda: os.environ.get("SSL_CERT_FILE", "/root/.ccr/ca-bundle.crt")
    import edge_tts
    proxy = os.environ.get("HTTPS_PROXY")
    sem = asyncio.Semaphore(int(os.environ.get("TTS_CONCURRENCY", "12")))
    failed = []

    async def one(l):
        path = os.path.join(OUT, l["key"] + ".mp3")
        if os.path.exists(path) and os.path.getsize(path) > 1000:
            return
        async with sem:
            v = VOICES["allan" if l["who"] == "coach" else l["who"]]  # coach＝顧問 Allan，用 Allan 原聲
            for attempt in range(12):
                try:
                    await edge_tts.Communicate(say(l["text"]), v["voice"], rate=v["rate"], pitch=v["pitch"], proxy=proxy).save(path + ".part")
                    if os.path.getsize(path + ".part") > 1000:
                        os.replace(path + ".part", path)
                        return
                except Exception:
                    pass
                await asyncio.sleep(1 + attempt * 0.5)
            failed.append(l["key"])

    await asyncio.gather(*(one(l) for l in lines))
    keep = {l["key"] + ".mp3" for l in lines}
    for f in os.listdir(OUT):
        if f not in keep:
            os.remove(os.path.join(OUT, f))
    have = {l["key"]: l["key"] + ".mp3" for l in lines if os.path.exists(os.path.join(OUT, l["key"] + ".mp3"))}
    with open(os.path.join(GAME, "js", "data", "voice.js"), "w", encoding="utf-8") as f:
        f.write("// 語音對照表（由 tools/build_voice.py 產生）：台詞雜湊 → assets/voice 下的檔名\nAUDIT.voice = %s;\n" % json.dumps(have, separators=(",", ":")))
    print(f"voice: {len(have)}/{len(lines)} lines, failed {len(failed)}")


asyncio.run(main())
