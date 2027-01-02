"""Bring the 40-character asset pack (20 travellers, a male and a female appearance of each) into the app.

Usage (needs Pillow, numpy):
    python scripts/characters/import_pack.py <unpacked pack folder>

The pack is never changed and is not kept in the repository. Every one of its 640 motion strips turns out to be its 20
poses put in a fixed order and lifted by a few pixels, so the app ships one pose atlas per appearance and plays the same
frames from it (src/features/character/travel/motions.ts). This script proves that for every strip, and stops if it is not so.

Outputs: assets/characters/travel/<id>-<gender>.webp           pose atlas, 960x768: rows down/right/up/left, columns poses
         assets/characters/travel/<id>-<gender>-portrait.webp  picture for the picker
         src/features/character/travel/assets.ts               registry
"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

CELL, POSES = 192, ['idle', 'walk_a', 'walk_b', 'jump', 'cheer']
DIRECTIONS = ['down', 'right', 'up', 'left']
# Keep in step with motions.ts (tests/social.test.mjs reads these numbers from here).
MOTIONS = {
    'idle': [[0, 0], [0, -1], [0, -2], [0, -1]],
    'walk': [[0, 0], [1, 0], [0, 0], [2, 0]],
    'jump': [[0, 0], [3, -8], [3, -16], [3, -8], [0, 0]],
    'cheer': [[0, 0], [4, -2], [4, -5], [4, -2], [0, 0]],
}
ROOT = Path(__file__).resolve().parents[2]


def rgba(path):
    return np.array(Image.open(path).convert('RGBA'))


def lifted(cell, dy):
    out = np.zeros_like(cell)
    out[:CELL + dy] = cell[-dy:]
    return out


def character(job):
    """One traveller: both appearances proven, packed and written. Returns its registry row and the largest colour change."""
    pack, c = job
    out, entry, worst, strips = ROOT / 'assets/characters/travel', [], 0, 0
    where = f"../../../../assets/characters/travel/{c['id']}"
    for gender in ('male', 'female'):
        v = c['variants'][gender]
        atlas = rgba(pack / v['poseAtlas'])
        assert atlas.shape == (CELL * 4, CELL * 5, 4), v['poseAtlas']
        for r, d in enumerate(DIRECTIONS):
            poses = [atlas[r * CELL:(r + 1) * CELL, k * CELL:(k + 1) * CELL] for k in range(5)]
            for name, frames in MOTIONS.items():
                a = v['animations'][d][name]
                made = np.concatenate([lifted(poses[k], dy) if dy else poses[k] for k, dy in frames], axis=1)
                assert np.array_equal(made, rgba(pack / a['path'])), a['path']
                strips += 1
        file = out / f"{c['id']}-{gender}.webp"
        # Outlines stay sharp and transparency exact; each colour moves by 4 of 255 at most, for well under half the size.
        kept = atlas.copy()
        kept[..., :3] = np.minimum((atlas[..., :3].astype(int) + 4) // 8 * 8, 255)
        kept[atlas[..., 3] == 0] = 0
        Image.fromarray(kept).save(file, 'WEBP', lossless=True, quality=80, method=4)
        back = rgba(file)
        assert np.array_equal(back[..., 3], atlas[..., 3]), file
        seen = atlas[..., 3] > 0
        error = np.abs(back[seen][:, :3].astype(int) - atlas[seen][:, :3])
        assert error.max() <= 4, file
        worst = max(worst, int(error.max()))
        portrait = Image.open(pack / v['portrait']).convert('RGBA')
        portrait.thumbnail((280, 280), Image.LANCZOS)
        portrait.save(out / f"{c['id']}-{gender}-portrait.webp", 'WEBP', quality=88, method=4)
        top = int(np.argwhere(atlas[:CELL, :CELL, 3] > 40)[:, 0].min())
        entry.append(f"    {gender}: {{ atlas: require('{where}-{gender}.webp'), portrait: require('{where}-{gender}-portrait.webp'), top: {top} }},")
    return (f"  {c['id']}: {{ name: '{c['name']}', concept: '{c['concept']}', defaultGender: '{c['defaultGender']}', variants: {{\n"
            + '\n'.join(entry) + '\n  } },'), worst, strips


def main(pack):
    manifest = json.loads((pack / 'manifest.json').read_text(encoding='utf-8'))
    assert manifest['poseColumns'] == POSES and manifest['anchor'] == {'x': 96, 'y': 169}
    out = ROOT / 'assets/characters/travel'
    out.mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(5) as pool:
        done = list(pool.map(character, [(pack, c) for c in manifest['characters']]))
    rows, worst, strips = [d[0] for d in done], max(d[1] for d in done), sum(d[2] for d in done)
    assert strips == 640 and len(rows) == 20
    (ROOT / 'src/features/character/travel/assets.ts').write_text(
        "// Written by scripts/characters/import_pack.py from the asset pack; do not edit by hand.\n"
        "import type { CharacterId, Gender } from './motions';\n\n"
        "export type Variant = { /** Pose atlas: a row per direction, a column per pose. */ atlas: number; portrait: number; /** Where the head starts in the front idle cell. */ top: number };\n"
        "export const characters: Record<CharacterId, { name: string; concept: string; defaultGender: Gender; variants: Record<Gender, Variant> }> = {\n"
        + '\n'.join(rows) + "\n};\n", encoding='utf-8', newline='\n')
    size = sum(f.stat().st_size for f in out.iterdir()) / 1e6
    print(f'{strips} strips match, {len(rows) * 2} appearances, {size:.1f} MB, colours within {worst}/255')


if __name__ == '__main__':
    main(Path(sys.argv[1]))
