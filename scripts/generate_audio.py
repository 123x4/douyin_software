#!/usr/bin/env python3
"""
Procedural ASMR WAV sound synthesizer for 《赛博捏捏乐》.
Generates compact, crisp 22050 Hz 16-bit mono PCM WAV files so they work
reliably via `new Audio(path)` on both web browsers and Douyin Xiaozhan devices.
"""
import math
import os
import random
import struct
import wave

SAMPLE_RATE = 22050
OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "games", "cyber-squishy", "assets", "audio")


def save_wav(filename: str, samples: list[float]) -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    path = os.path.join(OUT_DIR, filename)
    peak = max((abs(s) for s in samples), default=1.0)
    scale = 0.88 / peak if peak > 1e-6 else 1.0
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        frames = bytearray()
        for s in samples:
            v = max(-1.0, min(1.0, s * scale))
            frames.extend(struct.pack("<h", int(v * 32767)))
        wf.writeframes(frames)


def gen_jelly_squish() -> list[float]:
    """Juicy elastic boing + soft rubbery pop."""
    dur = 0.22
    n = int(SAMPLE_RATE * dur)
    out = []
    phase = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        # Elastic pitch sweep: drops slightly then bounces upward
        freq = 210.0 + 260.0 * math.exp(-t * 18.0) * math.sin(2 * math.pi * 11.0 * t + 0.4) + 120.0 * math.exp(-t * 26.0)
        phase += 2 * math.pi * max(80.0, freq) / SAMPLE_RATE
        env = (1.0 - math.exp(-t * 140.0)) * math.exp(-t * 14.0)
        body = math.sin(phase) * 0.75 + math.sin(phase * 2.0) * 0.18
        # Soft wet pop transient at start
        pop = math.sin(2 * math.pi * (520.0 + 380.0 * t) * t) * math.exp(-t * 65.0) * 0.35
        out.append((body + pop) * env)
    return out


def gen_crisp_crack() -> list[float]:
    """Authentic '脆皮捏捏' sugary shell crackle bursts."""
    rng = random.Random(42)
    dur = 0.18
    n = int(SAMPLE_RATE * dur)
    out = [0.0] * n
    # 5 micro-crackles spaced across 120ms
    bursts = [0.005, 0.022, 0.044, 0.072, 0.105]
    for idx, start in enumerate(bursts):
        b_start = int(start * SAMPLE_RATE)
        b_len = int(0.026 * SAMPLE_RATE)
        amp = 1.0 - idx * 0.12
        prev = 0.0
        for j in range(b_len):
            pos = b_start + j
            if pos >= n:
                break
            lt = j / SAMPLE_RATE
            env = math.exp(-lt * 160.0)
            white = rng.uniform(-1.0, 1.0)
            # High-pass-ish crisp snap
            hp = white - 0.65 * prev
            prev = white
            ring = math.sin(2 * math.pi * (2400.0 + idx * 320.0) * lt) * 0.35
            out[pos] += (hp * 0.75 + ring) * env * amp
    return out


def gen_bubble_pop(base_freq: float) -> list[float]:
    """Crisp, musical soap/vinyl bubble pop."""
    dur = 0.12
    n = int(SAMPLE_RATE * dur)
    out = []
    phase = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        # Rapid upward chirp gives classic bubble pop character
        freq = base_freq * (0.65 + 1.35 * (1.0 - math.exp(-t * 55.0)))
        phase += 2 * math.pi * freq / SAMPLE_RATE
        env = (1.0 - math.exp(-t * 300.0)) * math.exp(-t * 34.0)
        click = math.sin(2 * math.pi * 1900.0 * t) * math.exp(-t * 140.0) * 0.25
        out.append((math.sin(phase) * 0.85 + click) * env)
    return out


def gen_woodfish_knock() -> list[float]:
    """Warm, hollow resonant wooden percussion knock (电子木鱼)."""
    dur = 0.28
    n = int(SAMPLE_RATE * dur)
    out = []
    for i in range(n):
        t = i / SAMPLE_RATE
        # Hollow woodfish overtone ratios (approx 1 : 2.38 : 3.92)
        f0 = 490.0 * (1.0 + 0.06 * math.exp(-t * 90.0))
        s1 = math.sin(2 * math.pi * f0 * t) * math.exp(-t * 16.0)
        s2 = math.sin(2 * math.pi * f0 * 2.38 * t) * math.exp(-t * 32.0) * 0.42
        s3 = math.sin(2 * math.pi * f0 * 3.92 * t) * math.exp(-t * 55.0) * 0.18
        attack = 1.0 - math.exp(-t * 450.0)
        out.append((s1 + s2 + s3) * attack)
    return out


def gen_slime_squelch() -> list[float]:
    """Viscous, bubbly ASMR slime squelch."""
    rng = random.Random(99)
    dur = 0.24
    n = int(SAMPLE_RATE * dur)
    out = []
    lp = 0.0
    phase = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        # Wobbly formant sweep
        freq = 320.0 + 210.0 * math.sin(2 * math.pi * 14.0 * t) * math.exp(-t * 6.0)
        phase += 2 * math.pi * max(110.0, freq) / SAMPLE_RATE
        env = math.sin(math.pi * min(1.0, t / dur)) ** 0.7 * math.exp(-t * 5.0)
        noise = rng.uniform(-1.0, 1.0)
        lp = lp * 0.82 + noise * 0.18
        bubble = math.sin(phase) * 0.65 + math.sin(phase * 1.5) * 0.2
        out.append((bubble + lp * 0.55) * env)
    return out


def gen_fever_fanfare() -> list[float]:
    """Shimmering neon pentatonic arpeggio for Fever & Finish."""
    dur = 0.58
    n = int(SAMPLE_RATE * dur)
    notes = [523.25, 659.25, 783.99, 1046.50, 1318.51]  # C5 E5 G5 C6 E6
    out = [0.0] * n
    for idx, freq in enumerate(notes):
        start = int(idx * 0.065 * SAMPLE_RATE)
        for i in range(start, n):
            lt = (i - start) / SAMPLE_RATE
            env = (1.0 - math.exp(-lt * 180.0)) * math.exp(-lt * 5.8)
            val = (math.sin(2 * math.pi * freq * lt) * 0.7 + math.sin(2 * math.pi * freq * 2.0 * lt) * 0.22) * env
            out[i] += val * 0.36
    return out


def main() -> None:
    save_wav("jelly_squish.wav", gen_jelly_squish())
    save_wav("crisp_crack.wav", gen_crisp_crack())
    save_wav("bubble_pop_1.wav", gen_bubble_pop(440.0))
    save_wav("bubble_pop_2.wav", gen_bubble_pop(554.37))
    save_wav("bubble_pop_3.wav", gen_bubble_pop(659.25))
    save_wav("woodfish_knock.wav", gen_woodfish_knock())
    save_wav("slime_squelch.wav", gen_slime_squelch())
    save_wav("fever_fanfare.wav", gen_fever_fanfare())
    total = sum(os.path.getsize(os.path.join(OUT_DIR, f)) for f in os.listdir(OUT_DIR) if f.endswith(".wav"))
    print(f"Generated 8 ASMR WAV files in {OUT_DIR} (total {total / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
