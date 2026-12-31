#!/usr/bin/env python3
"""
Procedural ASMR WAV sound synthesizer for 《治愈捏捏乐 / Taba Squishy Studio》.
Generates compact, realistic 22050 Hz 16-bit mono PCM WAV files covering:
- Soft silicone press & sticky release pop (Taba 猫爪)
- Airy velvety slow-rebound foam squish (草莓大福)
- 3 distinct crisp wax-shell crackles (脆皮爆浆)
- Juicy elastic pudding wobble (布丁奶冻)
- 2 authentic PVC zip-bag crinkle/rustle textures (隔袋捏)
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


def gen_silicone_press() -> list[float]:
    """Soft, fleshy Taba silicone press: warm low thump + subtle wet suction."""
    rng = random.Random(101)
    dur = 0.20
    n = int(SAMPLE_RATE * dur)
    out = []
    phase = 0.0
    lp = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        # Downward warm rubbery pitch bend
        freq = 165.0 + 135.0 * math.exp(-t * 22.0) - 35.0 * t
        phase += 2 * math.pi * max(70.0, freq) / SAMPLE_RATE
        env = (1.0 - math.exp(-t * 95.0)) * math.exp(-t * 15.0)
        body = math.sin(phase) * 0.72 + math.sin(phase * 1.98) * 0.16
        # Soft filtered silicone skin friction
        noise = rng.uniform(-1.0, 1.0)
        lp = lp * 0.86 + noise * 0.14
        wet = math.sin(2 * math.pi * (420.0 + 260.0 * math.sin(t * 40.0)) * t) * math.exp(-t * 38.0) * 0.18
        out.append((body + lp * 0.32 + wet) * env)
    return out


def gen_silicone_release() -> list[float]:
    """Sticky gentle '啵叽' suction release when lifting finger off Taba silicone."""
    dur = 0.14
    n = int(SAMPLE_RATE * dur)
    out = []
    phase = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        # Quick upward suction chirp
        freq = 260.0 + 460.0 * (1.0 - math.exp(-t * 42.0))
        phase += 2 * math.pi * freq / SAMPLE_RATE
        env = (1.0 - math.exp(-t * 220.0)) * math.exp(-t * 28.0)
        out.append((math.sin(phase) * 0.8 + math.sin(phase * 2.0) * 0.15) * env)
    return out


def gen_foam_squish() -> list[float]:
    """Airy, velvety slow-rebound memory-foam / mochi compression sound."""
    rng = random.Random(202)
    dur = 0.28
    n = int(SAMPLE_RATE * dur)
    out = []
    lp1 = 0.0
    lp2 = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        white = rng.uniform(-1.0, 1.0)
        # Band-shaped soft velvet air puff
        lp1 = lp1 * 0.72 + white * 0.28
        lp2 = lp2 * 0.92 + lp1 * 0.08
        band = lp1 - lp2 * 0.75
        env = math.sin(math.pi * min(1.0, t / dur)) ** 0.85 * math.exp(-t * 4.5)
        soft_thump = math.sin(2 * math.pi * (120.0 - 40.0 * t) * t) * math.exp(-t * 22.0) * 0.35
        out.append((band * 1.15 + soft_thump) * env)
    return out


def gen_wax_crack(seed: int, base_pitch: float) -> list[float]:
    """Ultra-crisp '脆皮捏捏' sugar/wax shell micro-fracture bursts."""
    rng = random.Random(seed)
    dur = 0.17
    n = int(SAMPLE_RATE * dur)
    out = [0.0] * n
    # 4 to 6 tight micro-snaps
    offsets = sorted([rng.uniform(0.002, 0.115) for _ in range(5)])
    for idx, start in enumerate(offsets):
        b_start = int(start * SAMPLE_RATE)
        b_len = int(0.022 * SAMPLE_RATE)
        amp = rng.uniform(0.65, 1.0) * (1.0 - idx * 0.09)
        prev = 0.0
        for j in range(b_len):
            pos = b_start + j
            if pos >= n:
                break
            lt = j / SAMPLE_RATE
            env = math.exp(-lt * 195.0)
            white = rng.uniform(-1.0, 1.0)
            hp = white - 0.72 * prev
            prev = white
            snap = math.sin(2 * math.pi * (base_pitch + idx * 280.0) * lt) * 0.32
            out[pos] += (hp * 0.82 + snap) * env * amp
    return out


def gen_pudding_boing() -> list[float]:
    """Juicy, wobbly 'duang~' jelly/pudding bounce."""
    dur = 0.30
    n = int(SAMPLE_RATE * dur)
    out = []
    phase = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        # Expressive elastic pitch wobble
        freq = 185.0 + 190.0 * math.exp(-t * 10.5) * math.sin(2 * math.pi * 9.5 * t + 0.35) + 95.0 * math.exp(-t * 22.0)
        phase += 2 * math.pi * max(75.0, freq) / SAMPLE_RATE
        env = (1.0 - math.exp(-t * 150.0)) * math.exp(-t * 9.5)
        body = math.sin(phase) * 0.8 + math.sin(phase * 2.0) * 0.16
        out.append(body * env)
    return out


def gen_bag_crinkle(seed: int) -> list[float]:
    """Authentic clear PVC zip-bag rustle/crinkle ASMR for '隔袋捏'."""
    rng = random.Random(seed)
    dur = 0.15
    n = int(SAMPLE_RATE * dur)
    out = [0.0] * n
    # Scattered crisp high-frequency plastic folds
    for _ in range(9):
        start = int(rng.uniform(0.0, 0.11) * SAMPLE_RATE)
        length = int(rng.uniform(0.006, 0.018) * SAMPLE_RATE)
        amp = rng.uniform(0.35, 0.95)
        prev1 = 0.0
        prev2 = 0.0
        for j in range(length):
            pos = start + j
            if pos >= n:
                break
            lt = j / SAMPLE_RATE
            env = math.sin(math.pi * j / max(1, length)) * math.exp(-lt * 85.0)
            w = rng.uniform(-1.0, 1.0)
            # Crisp high-pass plastic sheen
            hp = w - 1.15 * prev1 + 0.35 * prev2
            prev2 = prev1
            prev1 = w
            out[pos] += hp * env * amp * 0.55
    return out


def gen_wax_shatter_big() -> list[float]:
    """Cascade of ultra-thin crisp wax flakes shattering on a swipe ('三根连碎')."""
    rng = random.Random(307)
    dur = 0.28
    n = int(SAMPLE_RATE * dur)
    out = [0.0] * n
    for k in range(11):
        start = int((k * 0.018 + rng.uniform(0.0, 0.012)) * SAMPLE_RATE)
        b_len = int(rng.uniform(0.014, 0.026) * SAMPLE_RATE)
        amp = rng.uniform(0.55, 1.0) * (1.0 - k * 0.045)
        pitch = rng.uniform(1900.0, 3400.0)
        prev = 0.0
        for j in range(b_len):
            pos = start + j
            if pos >= n:
                break
            lt = j / SAMPLE_RATE
            env = math.exp(-lt * 175.0)
            w = rng.uniform(-1.0, 1.0)
            hp = w - 0.78 * prev
            prev = w
            crisp = math.sin(2 * math.pi * pitch * lt) * 0.28
            out[pos] += (hp * 0.85 + crisp) * env * amp
    return out


def gen_slime_stretch() -> list[float]:
    """Glossy, wet, viscous slime kneading & elastic strand stretch ASMR."""
    rng = random.Random(409)
    dur = 0.22
    n = int(SAMPLE_RATE * dur)
    out = []
    lp = 0.0
    phase = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        freq = 280.0 + 230.0 * math.sin(2 * math.pi * 12.5 * t) * math.exp(-t * 5.0)
        phase += 2 * math.pi * max(110.0, freq) / SAMPLE_RATE
        env = math.sin(math.pi * min(1.0, t / dur)) ** 0.75 * math.exp(-t * 4.5)
        w = rng.uniform(-1.0, 1.0)
        lp = lp * 0.80 + w * 0.20
        squelch = math.sin(phase) * 0.6 + math.sin(phase * 1.65) * 0.22
        # Tiny wet bubble pop in the middle
        micro_pop = math.sin(2 * math.pi * 680.0 * t) * math.exp(-((t - 0.09) ** 2) / 0.00018) * 0.45
        out.append((squelch + lp * 0.48 + micro_pop) * env)
    return out


def main() -> None:
    # Clean old unused audio files if present
    if os.path.isdir(OUT_DIR):
        for f in os.listdir(OUT_DIR):
            if f.endswith(".wav"):
                os.remove(os.path.join(OUT_DIR, f))

    save_wav("silicone_press.wav", gen_silicone_press())
    save_wav("silicone_release.wav", gen_silicone_release())
    save_wav("foam_squish.wav", gen_foam_squish())
    save_wav("wax_crack_1.wav", gen_wax_crack(41, 2300.0))
    save_wav("wax_crack_2.wav", gen_wax_crack(53, 2750.0))
    save_wav("wax_crack_3.wav", gen_wax_crack(67, 2050.0))
    save_wav("pudding_boing.wav", gen_pudding_boing())
    save_wav("bag_crinkle_1.wav", gen_bag_crinkle(81))
    save_wav("bag_crinkle_2.wav", gen_bag_crinkle(93))
    save_wav("wax_shatter_big.wav", gen_wax_shatter_big())
    save_wav("slime_stretch.wav", gen_slime_stretch())

    files = sorted(f for f in os.listdir(OUT_DIR) if f.endswith(".wav"))
    total = sum(os.path.getsize(os.path.join(OUT_DIR, f)) for f in files)
    print(f"Generated {len(files)} ASMR WAV files in {OUT_DIR} (total {total / 1024:.1f} KB): {', '.join(files)}")


if __name__ == "__main__":
    main()
