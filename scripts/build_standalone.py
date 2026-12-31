#!/usr/bin/env python3
"""
Bundles games/cyber-squishy/ (index.html + game.js + 8 WAV audio files)
into a zero-dependency standalone HTML file for instant preview & offline play.
"""
import base64
import json
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
GAME_DIR = os.path.join(ROOT, "games", "cyber-squishy")
AUDIO_DIR = os.path.join(GAME_DIR, "assets", "audio")

AUDIO_MAP = {
    "jelly": "jelly_squish.wav",
    "crack": "crisp_crack.wav",
    "pop1": "bubble_pop_1.wav",
    "pop2": "bubble_pop_2.wav",
    "pop3": "bubble_pop_3.wav",
    "woodfish": "woodfish_knock.wav",
    "slime": "slime_squelch.wav",
    "fever": "fever_fanfare.wav",
}


def build(out_path: str) -> None:
    with open(os.path.join(GAME_DIR, "index.html"), "r", encoding="utf-8") as f:
        html = f.read()
    with open(os.path.join(GAME_DIR, "game.js"), "r", encoding="utf-8") as f:
        js = f.read()

    embedded = {}
    for key, fname in AUDIO_MAP.items():
        with open(os.path.join(AUDIO_DIR, fname), "rb") as af:
            b64 = base64.b64encode(af.read()).decode("ascii")
            embedded[key] = f"data:audio/wav;base64,{b64}"

    inline_script = (
        f"<script>window.__EMBEDDED_AUDIO__ = {json.dumps(embedded)};</script>\n"
        f"<script>\n{js}\n</script>"
    )
    bundled = html.replace('<script src="./game.js"></script>', inline_script)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as out:
        out.write(bundled)
    print(f"Built standalone bundle: {out_path} ({os.path.getsize(out_path) / 1024:.1f} KB)")


if __name__ == "__main__":
    default_out = os.path.join(GAME_DIR, "dist", "cyber_squishy_standalone.html")
    targets = sys.argv[1:] or [default_out]
    for t in targets:
        build(t)
