# Draws public/inicio/info.webp and info-ao-alto.webp, the picture behind My info: a small neural network halfway through
# a thought. The weights are random but the signal is worked out for real; what weighs the most in it is what shines.
# To draw it again: python tools/build-network.py [folder] [how much of the full size, 0 to 1]   (needs numpy and Pillow)
import pathlib
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image

OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parent.parent / 'public' / 'inicio'
SCALE = float(sys.argv[2]) if len(sys.argv) > 2 else 1
rng = np.random.default_rng(23)

# --- The network: each layer a disc of neurons, narrow in the middle
NEURONS = [110, 76, 46, 22, 46, 76, 110]
RADII = [2.9, 2.2, 1.5, 0.8, 1.5, 2.2, 2.9]
GAP = 2.4


def disc(n, radius, x):
    k = np.arange(n) + 0.5
    r, a = radius * np.sqrt(k / n), k * np.pi * (3 - np.sqrt(5))
    return np.stack([np.full(n, x), r * np.cos(a), r * np.sin(a)], 1)


layers = [disc(n, r, (i - (len(NEURONS) - 1) / 2) * GAP) for i, (n, r) in enumerate(zip(NEURONS, RADII))]
signal = [np.clip(rng.normal(0, 1, NEURONS[0]), 0, None) ** 2]
lines = []
for a, b in zip(layers, layers[1:]):
    weights = rng.normal(0, 1, (len(b), len(a))) * np.exp(-((b[:, None, 1:] - a[None, :, 1:]) ** 2).sum(2) / 5)
    sent = weights * signal[-1] / (signal[-1].max() + 1e-9)
    felt = np.clip(sent.sum(1), 0, None) ** 1.5
    signal.append(felt / (felt.max() + 1e-9))
    to, of = np.nonzero(np.abs(weights) > 0.55)
    lines.append((a[of], b[to], np.abs(weights[to, of]), np.clip(sent[to, of], 0, None) * signal[-1][to]))
signal[0] /= signal[0].max()
start, end, weight, heat = (np.concatenate(x) for x in zip(*lines))
heat = heat / np.quantile(heat, 0.997)
heat = np.clip(heat, 0, 1.6)

# --- From a quiet blue to the amber of what is lit
QUIET, WARM, HOT = np.array([0.0, 0.19, 0.60]), np.array([1.0, 0.24, 0.05]), np.array([1.0, 0.62, 0.28])


def shade(h):
    h = np.clip(h, 0, 1)[:, None]
    return np.where(h < 0.5, QUIET + (WARM - QUIET) * h * 2, WARM + (HOT - WARM) * (h * 2 - 1))


def draw(name, width, height, eye, target, place, zoom, focus, blur, share):
    """`target` is looked at from `eye` and comes at `place` in the picture (0 to 1 from the top left)."""
    width, height = round(width * SCALE), round(height * SCALE)
    light = np.zeros((height * width, 3))
    ahead = np.subtract(target, eye).astype(float)
    ahead /= np.linalg.norm(ahead)
    side = np.cross(ahead, [0, 0, 1])
    side /= np.linalg.norm(side)
    up = np.cross(side, ahead)

    def splat(points, colour):
        """Points of light through a lens: sharp at the distance `focus`, a disc of light before and behind it."""
        q = points - eye
        z = q @ ahead
        spread = blur * np.abs(1 / focus - 1 / np.maximum(z, 0.2))
        r, a = np.sqrt(rng.random(len(q))) * spread, rng.random(len(q)) * 2 * np.pi
        k = zoom * height
        x = (width * place[0] + k * (q @ side / z + r * np.cos(a))).astype(int)
        y = (height * place[1] - k * (q @ up / z + r * np.sin(a))).astype(int)
        seen = (z > 0.4) & (x >= 0) & (x < width) & (y >= 0) & (y < height)
        at = y[seen] * width + x[seen]
        for c in range(3):
            light[:, c] += np.bincount(at, colour[seen, c], height * width)

    total = int(share * width * height)
    unit = width * height / total * (height / 1600) ** -1
    # The connections: more points where there is more to show, each worth the less.
    length = np.linalg.norm(end - start, axis=1)
    bright = (0.16 * weight**2 + 5 * heat**1.2) * length
    odds = np.sqrt(bright)
    odds /= odds.sum()
    pulse = rng.random(len(start))
    for _ in range(max(1, total // 4_000_000)):
        i = rng.choice(len(start), min(total, 4_000_000), p=odds)
        t = rng.random(len(i))[:, None]
        bow = np.sin(np.pi * t) * 0.10 * length[i, None]
        p = start[i] * (1 - t) + end[i] * t
        p[:, 1:] *= 1 - bow * 0.8
        run = 1 + 5 * np.exp(-(((t[:, 0] - pulse[i]) / 0.035) ** 2)) * (heat[i] > 0.15)
        splat(p, shade(heat[i]) * (bright[i] / odds[i] / len(start) * run * unit * 0.16)[:, None])
    # The neurons: small balls, the lit ones larger.
    for balls, lit in zip(layers, signal):
        n = max(2000, int(60_000 * SCALE))
        for p, s in zip(balls, lit):
            v = rng.normal(0, 1, (n, 3))
            v *= (0.016 + 0.022 * min(1, s)) / np.linalg.norm(v, axis=1)[:, None]
            splat(p + v, np.repeat(shade(np.array([0.05 + s * 1.2])) * (0.22 + 2.2 * s) * 420 * (height / 1600) ** 2 / n, n, 0))

    light = light.reshape(height, width, 3)
    # The glow round what is lit, wide and narrow (three box blurs come close enough to a round one).
    for size, part in ((0.006, 0.20), (0.03, 0.13), (0.10, 0.06)):
        glow, r = np.minimum(light, 14), max(1, round(size * height))
        for _ in range(3):
            for axis in (0, 1):
                s = np.cumsum(np.pad(glow, [(r + 1, r) if d == axis else (0, 0) for d in range(3)], mode='edge'), axis)
                n = glow.shape[axis]
                glow = (np.take(s, np.arange(2 * r + 1, n + 2 * r + 1), axis) - np.take(s, np.arange(n), axis)) / (2 * r + 1)
        light = light + glow * part
    light += np.array([0.0010, 0.0020, 0.0050])
    # (Bright to white by the strongest colour, so that the amber stays amber.)
    top = light.max(2, keepdims=True)
    light = light / top * (1 - np.exp(-1.25 * top)) + np.clip(top - 2.5, 0, None) * 0.05
    picture = np.clip(light, 0, 1) ** (1 / 2.2) * 255 + rng.uniform(-0.8, 0.8, (height, width, 1))
    Image.fromarray(np.clip(picture, 0, 255).astype(np.uint8)).save(OUT / name, quality=88, method=6, use_sharp_yuv=True)
    print(name, width, height, (OUT / name).stat().st_size // 1024, 'KB')


VIEWS = {
    'info.webp': dict(width=2560, height=1600, eye=(9.5, -5.2, 2.6), target=(1.2, 1.2, -0.3), place=(0.68, 0.45), zoom=0.86, focus=8, blur=0.2, share=14),
    'info-ao-alto.webp': dict(width=1080, height=1620, eye=(9.5, -5.2, 2.6), target=(1.2, 1.2, -0.3), place=(0.46, 0.38), zoom=0.56, focus=8, blur=0.2, share=14),
}

if __name__ == '__main__':
    with ProcessPoolExecutor(2) as pool:
        for done in [pool.submit(draw, name, **view) for name, view in VIEWS.items()]:
            done.result()
