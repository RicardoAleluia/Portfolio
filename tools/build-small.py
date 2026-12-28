# Writes public/textures/small: the photographs of public/textures again, smaller, for phones (src/lib/textures.js).
# To be run again when one of them changes: python tools/build-small.py   (needs Pillow)
import pathlib

from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent.parent / 'public' / 'textures'
OUT = HERE / 'small'
# The longest side of each, by folder: what is written on has to stay readable.
SIDES = {'pbr': 512, 'plants': 512, 'city': 512, 'board': 1024, 'moon': 1024, '.': 1024}
SPARED = {'moon/small.webp', 'city/leaves.webp', 'city/around.webp'}

total = 0
for path in sorted(HERE.rglob('*')):
    name = path.relative_to(HERE)
    if path.suffix not in ('.jpg', '.webp') or name.parts[0] == 'small' or name.as_posix() in SPARED:
        continue
    side = 1024 if name.as_posix() == 'city/window.webp' else SIDES[name.parts[0] if len(name.parts) > 1 else '.']
    picture = Image.open(path)
    k = min(1, side / max(picture.size))
    if k < 1:
        picture = picture.resize([max(1, round(s * k)) for s in picture.size], Image.LANCZOS)
    to = (OUT / name).with_suffix('.webp')
    to.parent.mkdir(parents=True, exist_ok=True)
    picture.save(to, 'WEBP', quality=88, method=6)
    total += to.stat().st_size
print(f'{total / 1e6:.1f} MB')
