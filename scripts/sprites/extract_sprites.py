"""Extract the couple's pixel-art sprites into transparent, baseline-aligned frames.

Usage (needs Pillow, numpy, scipy):
    python scripts/sprites/extract_sprites.py

Inputs (never modified): assets/characters/source/couple-sprites-01.png (dark sheet)
                         assets/characters/source/couple-sprites-02.png (light sheet)
Outputs: assets/characters/frames/<who>/<anim>_<n>.png   individual transparent frames
         assets/characters/<who>.png                      atlas used by the app
         assets/characters/{emotes,icons}/*.png           faces, effects and items
         assets/characters/preview.png                    review sheet (not bundled)
         assets/characters/couple-scene.jpg               title art for the login screen
         src/features/world/sprite-frames.ts              generated frame manifest (data only)
         src/features/world/sprite-assets.ts              generated image requires

The sheets are illustrations laid out in labelled panels, not exact grids. Each
panel below is only a generous search window. Inside it the script removes the
panel background by flood fill from the window edges, finds the real character
areas with connected components, drops label text by horizontal bands, assigns
loose effects (dust, stars, hearts) to the nearest character, and checks that the
number of figures matches what the sheet says. Nothing is cut on a fixed grid.
"""
from __future__ import annotations

import json
import sys
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "assets" / "characters" / "source"
OUT = ROOT / "assets" / "characters"
CELL = 128          # output frame size (square)
BASELINE = 118      # y of the feet inside a frame
TARGET_HEIGHT = 92  # standing idle height in output pixels


@dataclass
class Window:
    sheet: str          # "dark" | "light"
    who: str            # "boy" | "girl" | "fx"
    anim: str
    box: tuple          # x0, y0, x1, y1 search window (header excluded)
    expect: int         # how many figures the sheet shows
    grounded: bool = True  # figures stand on a common ground line


# Search windows, measured from the sheets. Headers/titles are outside the boxes.
WINDOWS = [
    # Light sheet (couple-sprites-02): 4 frames per motion, interactions as single poses.
    Window("light", "boy", "dir", (230, 50, 606, 182), 4),            # front, right, back, left
    Window("light", "boy", "idle", (230, 246, 535, 350), 4),
    Window("light", "boy", "walk", (550, 246, 874, 350), 4),
    Window("light", "boy", "run", (887, 246, 1197, 350), 4),
    Window("light", "boy", "jump", (230, 392, 535, 502), 4),
    Window("light", "boy", "pose", (555, 388, 1197, 478), 5),         # photo, eat, map, cheer, tired
    Window("light", "girl", "dir", (240, 568, 624, 698), 4),
    Window("light", "girl", "idle", (240, 762, 542, 858), 4),
    Window("light", "girl", "walk", (557, 762, 876, 858), 4),
    Window("light", "girl", "run", (892, 762, 1197, 858), 4),
    Window("light", "girl", "jump", (240, 902, 545, 1014), 4),
    Window("light", "girl", "pose", (570, 902, 1197, 985), 5),        # photo, eat, map, heart, cheer
    # Dark sheet (couple-sprites-01): multi-frame actions. Its idle rows only calibrate the scale.
    Window("dark", "girl", "idle_dark", (545, 44, 822, 140), 4),
    Window("dark", "boy", "idle_dark", (545, 318, 826, 414), 4),
    Window("dark", "girl", "photo", (778, 180, 1016, 276), 3),
    Window("dark", "girl", "eat", (1032, 180, 1268, 276), 3),
    Window("dark", "girl", "cheer", (1282, 180, 1521, 276), 3),
    Window("dark", "boy", "photo", (778, 452, 1016, 546), 3),
    Window("dark", "boy", "eat", (1032, 452, 1268, 546), 3),
    Window("dark", "boy", "cheer", (1282, 452, 1521, 546), 3),
]
# Faces and small icons (light sheet). Labels sit below the band and are dropped.
EXTRAS = [
    Window("light", "boy", "emote", (625, 52, 1196, 150), 6, False),   # 기본 신남 졸림 당황 감동 배고픔
    Window("light", "girl", "emote", (642, 566, 1196, 665), 6, False), # 기본 웃음 윙크 신남 놀람 맛있어
    Window("light", "fx", "emoticon1", (1220, 52, 1524, 108), 5, False),   # heart ! drop ? zz
    Window("light", "fx", "emoticon2", (1220, 112, 1524, 168), 5, False),  # note sparkle scribble anger !!
    Window("light", "fx", "items1", (1220, 226, 1524, 302), 4, False),     # camera map binoculars suitcase
    Window("light", "fx", "items2", (1220, 300, 1524, 368), 6, False),     # backpack bowl skewer melon drink bag
]
NAMES = {
    ("boy", "dir"): ["front", "right", "back", "left"],
    ("girl", "dir"): ["front", "right", "back", "left"],
    # Single key poses from the light sheet. Multi-frame photo/eat/cheer come from the dark sheet.
    ("boy", "pose"): ["pose_photo", "pose_eat", "map", "pose_cheer", "tired"],
    ("girl", "pose"): ["pose_photo", "pose_eat", "map", "heart", "pose_cheer"],
    ("boy", "emote"): ["basic", "excited", "sleepy", "flustered", "moved", "hungry"],
    ("girl", "emote"): ["basic", "smile", "wink", "excited", "surprised", "yummy"],
    ("fx", "emoticon1"): ["heart", "exclaim", "drop", "question", "zzz"],
    ("fx", "emoticon2"): ["note", "sparkle", "scribble", "anger", "exclaim2"],
    ("fx", "items1"): ["camera", "map", "binoculars", "suitcase"],
    ("fx", "items2"): ["backpack", "bowl", "skewer", "melon", "drink", "bag"],
}


def background_mask(rgb: np.ndarray, sheet: str) -> np.ndarray:
    """True where a pixel belongs to the panel background reachable from the window edge."""
    if sheet == "light":
        # Panels are near-white; characters have dark outlines.
        border = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
        bg = np.median(border, axis=0)
        candidate = np.abs(rgb - bg).max(axis=2) < 34
    else:
        # Dark purple-grey gradient panels. Background pixels are cool (blue >= red) and
        # low in saturation; hair and clothes are warm browns, and sprite outlines are darker
        # than the panel, so the fill stops at the figure even where there is no white outline.
        lum = rgb @ np.array([0.299, 0.587, 0.114])
        spread = rgb.max(axis=2) - rgb.min(axis=2)
        candidate = (lum >= 26) & (lum < 175) & (rgb[..., 2] - rgb[..., 0] >= -4) & (spread < 34)
    labels, _ = ndimage.label(candidate)
    edge = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    bg = np.isin(labels, edge[edge > 0])
    if sheet == "dark":
        # Each figure sits in a soft, blurred drop shadow. Shadow is dark and smooth (low local
        # variation); hair, clothes and outlines are textured. Peel smooth dark pixels inward
        # from the background until texture starts.
        mean = ndimage.uniform_filter(lum, 3)
        sd = np.sqrt(np.maximum(ndimage.uniform_filter(lum * lum, 3) - mean * mean, 0))
        shadow = (lum < 95) & (spread < 40) & (sd < 7)
        for _ in range(80):
            peel = ~bg & ndimage.binary_dilation(bg) & shadow
            if not peel.any():
                break
            bg |= peel
    return bg


def bands(mask: np.ndarray, min_height: int):
    """Horizontal bands of foreground rows; small bands are label text."""
    rows = mask.any(axis=1)
    out, start = [], None
    for y, on in enumerate(list(rows) + [False]):
        if on and start is None:
            start = y
        elif not on and start is not None:
            if y - start >= min_height:
                out.append((start, y))
            start = None
    return out


def figures(mask: np.ndarray, expect: int, name: str = ""):
    """Split a band into figures by column gaps, merging loose effects into the nearest figure."""
    labels, count = ndimage.label(mask, structure=np.ones((3, 3)))
    boxes = ndimage.find_objects(labels)
    sizes = ndimage.sum(mask, labels, range(1, count + 1))
    parts = [(boxes[i], int(sizes[i]), i + 1) for i in range(count) if sizes[i] >= 12]
    big = sorted([p for p in parts if p[1] >= 0.25 * max(s for _, s, _ in parts)], key=lambda p: p[0][1].start)
    # Neighbouring big pieces that overlap horizontally belong to one figure (e.g. a detached hair tuft).
    groups: list[list] = []
    for p in big:
        if groups and p[0][1].start < max(q[0][1].stop for q in groups[-1]) - 4:
            groups[-1].append(p)
        else:
            groups.append([p])
    centres = [np.mean([(q[0][1].start + q[0][1].stop) / 2 for q in g]) for g in groups]
    # Bounding box of all figures, used to drop stray specks from neighbouring panels.
    y_lo = min(q[0][0].start for g in groups for q in g) - 14
    y_hi = max(q[0][0].stop for g in groups for q in g) + 14
    for p in parts:
        if any(p is q for g in groups for q in g):
            continue
        if p[1] < 80 and (p[0][0].stop < y_lo or p[0][0].start > y_hi or p[0][0].start > y_hi - 20):
            continue
        cx = (p[0][1].start + p[0][1].stop) / 2
        groups[int(np.argmin([abs(cx - c) for c in centres]))].append(p)
    out = []
    for g in groups:
        keep = np.isin(labels, [q[2] for q in g])
        ys, xs = np.nonzero(keep)
        out.append((keep, xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    if len(out) < expect:
        # Leftover shadow can join neighbours into one blob. Split at the emptiest columns,
        # searched around each expected boundary rather than cut on a fixed grid.
        print(f"  ~ {name}: {len(out)} blobs for {expect} figures, splitting at column minima")
        out = split_by_columns(mask, expect)
    if len(out) != expect:
        print(f"  ! {name}: found {len(out)} figures, sheet shows {expect}")
    return out


def split_by_columns(mask: np.ndarray, expect: int):
    cols = ndimage.uniform_filter1d(mask.sum(axis=0).astype(float), 5)
    xs = np.nonzero(cols > 0)[0]
    left, right = xs.min(), xs.max() + 1
    step = (right - left) / expect
    cuts = [left]
    for i in range(1, expect):
        centre = int(left + i * step)
        lo, hi = int(centre - step * 0.3), int(centre + step * 0.3)
        cuts.append(lo + int(np.argmin(cols[lo:hi])))
    cuts.append(right)
    out = []
    for a, b in zip(cuts, cuts[1:]):
        keep = np.zeros_like(mask)
        keep[:, a:b] = mask[:, a:b]
        # Keep only the main figure and pieces touching it inside this slice.
        labels, count = ndimage.label(keep, structure=np.ones((3, 3)))
        if count > 1:
            sizes = ndimage.sum(keep, labels, range(1, count + 1))
            keep = np.isin(labels, [i + 1 for i, sz in enumerate(sizes) if sz >= 0.02 * sizes.max()])
        ys, xs = np.nonzero(keep)
        out.append((keep, xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    return out


def soften_edges(rgba: np.ndarray, rgb: np.ndarray, bg_mask: np.ndarray, sheet: str):
    """Fade the one-pixel fringe next to the removed background instead of a hard halo."""
    fg = ~bg_mask
    edge = fg & ndimage.binary_dilation(bg_mask)
    if sheet == "light":
        dist = np.abs(rgb - 252).max(axis=2)
        rgba[..., 3] = np.where(edge, np.clip(dist * 4, 0, 255), rgba[..., 3])
    return rgba


def extract(images: dict, w: Window):
    rgb_full = images[w.sheet]
    x0, y0, x1, y1 = w.box
    rgb = rgb_full[y0:y1, x0:x1].astype(int)
    bg = background_mask(rgb, w.sheet)
    fg = ~bg
    fg = ndimage.binary_opening(fg, iterations=1) | (fg & ndimage.binary_dilation(ndimage.binary_opening(fg, iterations=1), iterations=2))
    band_list = bands(fg, 30 if w.grounded else 20)
    if not band_list:
        raise SystemExit(f"no figures in {w}")
    top, bottom = max(band_list, key=lambda b: b[1] - b[0])
    band = np.zeros_like(fg)
    band[top:bottom] = fg[top:bottom]
    rgba = np.dstack([rgb, np.where(fg, 255, 0)]).astype(np.uint8)
    rgba = soften_edges(rgba, rgb, bg, w.sheet)
    found = []
    for keep, a, b, c, d in figures(band, w.expect, f"{w.sheet} {w.who} {w.anim}"):
        piece = rgba[b:d, a:c].copy()
        piece[..., 3] = np.where(keep[b:d, a:c], piece[..., 3], 0)
        found.append({"img": piece, "x": a + x0, "y": b + y0, "ground": bottom + y0})
    return found


def body_centre(img: np.ndarray) -> float:
    """Horizontal centre of the head and torso (top 60%), steadier than the full box while walking."""
    alpha = img[..., 3] > 0
    ys = np.nonzero(alpha.any(axis=1))[0]
    cut = ys.min() + int((ys.max() - ys.min()) * 0.6)
    xs = np.nonzero(alpha[: cut + 1].any(axis=0))[0]
    cols = alpha[: cut + 1].sum(axis=0)
    return float((np.arange(len(cols)) * cols).sum() / max(1, cols.sum())) if len(xs) else img.shape[1] / 2


def head_width(img: np.ndarray) -> int:
    """Width of the head (top 30% of the main figure). Heads keep their size whether the
    character sits, cheers or holds something, so this matches scales across panels."""
    labels, count = ndimage.label(img[..., 3] > 0, structure=np.ones((3, 3)))
    if count == 0:
        return img.shape[1]
    sizes = ndimage.sum(img[..., 3] > 0, labels, range(1, count + 1))
    main = labels == int(np.argmax(sizes)) + 1
    rows = np.nonzero(main.any(axis=1))[0]
    top = main[rows.min(): rows.min() + max(4, int((rows.max() - rows.min()) * 0.3))]
    cols = np.nonzero(top.any(axis=0))[0]
    return int(cols.max() - cols.min() + 1)


def place(piece: dict, scale: float, ground: int) -> Image.Image:
    """Scale smoothly and put the feet on the shared baseline.

    The sheets are painted, not drawn on an exact pixel grid, so nearest-neighbour
    scaling at fractional sizes breaks outlines into jagged steps. Lanczos keeps them
    continuous (Pillow resamples RGBA with premultiplied alpha, so edges stay clean)."""
    img = piece["img"]
    h, w = img.shape[:2]
    size = (max(1, round(w * scale)), max(1, round(h * scale)))
    sprite = Image.fromarray(img, "RGBA").resize(size, Image.LANCZOS)
    cx = body_centre(np.asarray(sprite))
    # Distance between the figure's bottom and the panel ground keeps jumps in the air.
    lift = round((piece["ground"] - (piece["y"] + h)) * scale)
    cell = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    x = round(CELL / 2 - cx)
    y = BASELINE - size[1] - lift
    cell.paste(sprite, (x, y), sprite)
    return cell


def main():
    images = {
        "dark": np.asarray(Image.open(SRC / "couple-sprites-01.png").convert("RGB")),
        "light": np.asarray(Image.open(SRC / "couple-sprites-02.png").convert("RGB")),
    }
    frames: dict = {"boy": {}, "girl": {}}
    raw: dict = {}
    for w in WINDOWS:
        print(f"{w.sheet:5} {w.who:4} {w.anim}")
        raw[(w.who, w.anim)] = (w, extract(images, w))

    # Every panel is drawn at its own size. The light idle row sets the standing height;
    # every other panel is scaled so its heads match the idle heads.
    scales = {}
    for who in ("boy", "girl"):
        idle = raw[(who, "idle")][1]
        base = TARGET_HEIGHT / float(np.median([p["img"].shape[0] for p in idle]))
        head = base * float(np.median([head_width(p["img"]) for p in idle]))
        for (owner, anim), (w, pieces) in raw.items():
            if owner == who:
                scales[(who, anim)] = head / float(np.median([head_width(p["img"]) for p in pieces]))
        # Side-view motion rows share the idle panel's drawing size; side heads look narrower,
        # so head matching would wrongly enlarge them.
        for anim in ("idle", "walk", "run", "jump"):
            scales[(who, anim)] = base
        # Direction sprites are plain standing figures: match their full height to idle.
        scales[(who, "dir")] = TARGET_HEIGHT / float(np.median([p["img"].shape[0] for p in raw[(who, "dir")][1]]))
        print(f"scale {who}: " + ", ".join(f"{k[1]} {v:.2f}" for k, v in scales.items() if k[0] == who))

    for (who, anim), (w, pieces) in raw.items():
        if anim.endswith("_dark"):
            continue
        scale = scales[(who, anim)]
        names = NAMES.get((who, anim))
        for i, piece in enumerate(pieces):
            key = names[i] if names and i < len(names) else anim
            frames[who].setdefault(key, []).append(place(piece, scale, piece["ground"]))

    for who in ("boy", "girl"):
        folder = OUT / "frames" / who
        folder.mkdir(parents=True, exist_ok=True)
        for old in folder.glob("*.png"):
            old.unlink()
        for anim, cells in frames[who].items():
            for i, cell in enumerate(cells):
                cell.save(folder / f"{anim}_{i}.png")

    # Atlas: one row per animation, frames left to right.
    manifest = {}
    for who in ("boy", "girl"):
        rows = list(frames[who].items())
        width = max(len(c) for _, c in rows)
        atlas = Image.new("RGBA", (width * CELL, len(rows) * CELL), (0, 0, 0, 0))
        manifest[who] = {}
        for r, (anim, cells) in enumerate(rows):
            for i, cell in enumerate(cells):
                atlas.alpha_composite(cell, (i * CELL, r * CELL))
            manifest[who][anim] = {"row": r, "count": len(cells)}
        # Full RGBA: a 256-colour palette blotched the shading and hardened the soft edges.
        atlas.save(OUT / f"{who}.png", optimize=True)
        manifest[who]["_size"] = [atlas.width, atlas.height]

    # Emotes, emoticons and items keep their own size, trimmed and centred in 64px cells.
    extras_manifest = {}
    for w in EXTRAS:
        pieces = extract(images, w)
        names = NAMES[(w.who, w.anim)]
        folder = OUT / ("emotes" if w.anim == "emote" else "icons")
        folder.mkdir(parents=True, exist_ok=True)
        for i, piece in enumerate(pieces[: len(names)]):
            img = Image.fromarray(piece["img"], "RGBA")
            img.thumbnail((60, 60), Image.LANCZOS)
            cell = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
            cell.alpha_composite(img, ((64 - img.width) // 2, (64 - img.height) // 2))
            name = f"{w.who}-{names[i]}" if w.anim == "emote" else names[i]
            cell.save(folder / f"{name}.png")
            extras_manifest[name] = str((folder / f"{name}.png").relative_to(ROOT)).replace("\\", "/")

    write_preview(frames)
    write_manifest(manifest, extras_manifest)
    write_scene()


def write_preview(frames):
    """Review sheet: every frame on a checkerboard with the baseline drawn in red."""
    rows = [(who, anim, cells) for who in ("boy", "girl") for anim, cells in frames[who].items()]
    width = max(len(c) for *_, c in rows)
    label_w = 120
    sheet = Image.new("RGBA", (label_w + width * (CELL + 8), len(rows) * (CELL + 8) + 8), (250, 246, 238, 255))
    draw = ImageDraw.Draw(sheet)
    try:
        font = ImageFont.truetype("arial.ttf", 16)
    except OSError:
        font = ImageFont.load_default()
    for r, (who, anim, cells) in enumerate(rows):
        y = 8 + r * (CELL + 8)
        draw.text((8, y + CELL // 2 - 8), f"{who} {anim}", fill=(80, 60, 90, 255), font=font)
        for i, cell in enumerate(cells):
            x = label_w + i * (CELL + 8)
            for cy in range(0, CELL, 16):
                for cx in range(0, CELL, 16):
                    if (cx + cy) // 16 % 2 == 0:
                        draw.rectangle((x + cx, y + cy, x + cx + 15, y + cy + 15), fill=(226, 222, 230, 255))
            sheet.alpha_composite(cell, (x, y))
            draw.line((x, y + BASELINE, x + CELL - 1, y + BASELINE), fill=(230, 60, 80, 255))
            draw.line((x + CELL // 2, y, x + CELL // 2, y + CELL - 1), fill=(120, 160, 230, 160))
    sheet.save(OUT / "preview.png")


def write_manifest(manifest, extras):
    nl = chr(10)
    header = "// Generated by scripts/sprites/extract_sprites.py. Do not edit by hand."
    data = [
        header,
        f"export const CELL = {CELL};",
        f"export const BASELINE = {BASELINE};",
        "export const atlas = " + json.dumps(manifest, indent=2, ensure_ascii=False) + " as const;",
        "export type Who = keyof typeof atlas;",
        "export type Row = Exclude<keyof (typeof atlas)['boy'] | keyof (typeof atlas)['girl'], '_size'>;",
    ]
    (ROOT / "src" / "features" / "world" / "sprite-frames.ts").write_text(nl.join(data) + nl, encoding="utf8", newline=nl)
    lines = [
        header,
        "export const sheets = {",
        "  boy: require('../../../assets/characters/boy.png'),",
        "  girl: require('../../../assets/characters/girl.png'),",
        "};",
        "export const extras = {",
    ]
    for name, path in sorted(extras.items()):
        lines.append(f"  '{name}': require('../../../{path}'),")
    lines += ["};", "export type Extra = keyof typeof extras;",
              "export const scene = require('../../../assets/characters/couple-scene.jpg');"]
    (ROOT / "src" / "features" / "world" / "sprite-assets.ts").write_text(nl.join(lines) + nl, encoding="utf8", newline=nl)
    old = ROOT / "src" / "features" / "world" / "sprite-atlas.ts"
    if old.exists():
        old.unlink()


def write_scene():
    """The Osaka illustration, resized for the login screen."""
    scene = Image.open(SRC / "couple-scene.png").convert("RGB")
    scene.thumbnail((900, 900), Image.LANCZOS)
    scene.save(OUT / "couple-scene.jpg", quality=86, optimize=True)


if __name__ == "__main__":
    main()
