#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Export icons from the unpacked SWF sprites into public/icons.

Requires the FFDec sprite export (`-export sprite out/sprites`):
  out/sprites/DefineSprite_<charId>.../  with frames 1.png .. N.png

Steps:
  1. 105 perk icons in three states (out / over / down).
  2. Class emblems: in the SWF bitmaps only the 16 basic exclusive perks carry
     the battleframe emblem in the top-right corner; the 11 exclusive
     intermediate perks get the emblem of their class copied over, so every
     exclusive perk is marked the same way.
  3. 16 battleframe icons for the class picker (normal + hover).
  4. The padlock icon cropped to the glyph (the hit plate of the sprite is
     dropped — the button renders the padlock at the class-icon size).
"""
import json
import os
import shutil

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC_SPRITES = os.environ.get("SPRITES_DIR", "/home/wrexan/.hermes/cache/scratch/out/sprites")
OUT = os.path.join(HERE, "..", "public", "icons")
PERKS = json.load(open(os.path.join(HERE, "..", "src", "data", "perks.json"), encoding="utf-8"))
POS = json.load(open(os.path.join(HERE, "source", "slots_pos.json"), encoding="utf-8"))

# class number -> icon sprite id in the pcho class picker
FRAME_IDS = {
    10: 1246, 11: 1247, 12: 1248, 13: 1249,
    20: 1250, 21: 1251, 22: 1252,
    30: 1253, 31: 1254, 32: 1255,
    40: 1256, 41: 1257, 42: 1258,
    50: 1259, 51: 1260, 52: 1261,
}

# Padlock glyph bounds inside the 129x96 sprite frame (px)
LOCK_BOX = (38, 10, 88, 81)

# Colour of the "class locked" battleframe icon tint
LOCK_TINT = (255, 96, 78)

# Grid geometry of the 80x80 perk icons (emblem sits outside the 34px circle)
ICON_CENTER = 39.5
ICON_RING_INNER = 31.5


def sprite_dir(char_id: int) -> str:
    prefix = f"DefineSprite_{char_id}"
    for name in os.listdir(SRC_SPRITES):
        if name == prefix or name.startswith(prefix + "_") or name.startswith(prefix + "."):
            return os.path.join(SRC_SPRITES, name)
    raise FileNotFoundError(prefix)


def copy(src, dst):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    shutil.copyfile(src, dst)


def tint_icon(src_path: str, dst_path: str, rgb) -> None:
    """Recolour a light icon to one hue, keeping its luminance."""
    a = np.array(Image.open(src_path).convert("RGBA")).astype(np.float32)
    lum = a[..., 0] * 0.299 + a[..., 1] * 0.587 + a[..., 2] * 0.114
    k = (0.35 + 0.75 * lum / 255.0)[..., None]
    a[..., :3] = np.clip(np.array(rgb, dtype=np.float32) * k, 0, 255)
    Image.fromarray(a.astype("uint8")).save(dst_path)


def dilate(mask: np.ndarray, steps: int) -> np.ndarray:
    out = mask.copy()
    for _ in range(steps):
        p = np.pad(out, 1, mode="constant")
        out = p[1:-1, 1:-1] | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
    return out


def add_class_emblems(perks, pdir: str) -> int:
    """Copy the class emblem onto the 11 exclusive intermediate perk icons.

    The emblem pixels are taken from the basic exclusive perk of the same class
    (same icon template), so the result is pixel-identical to the originals:
    everything outside the circle (target transparent) plus the amber pixels
    that overlap the rim.
    """
    yy, xx = np.mgrid[0:80, 0:80]
    dist = np.hypot(xx - ICON_CENTER, yy - ICON_CENTER)
    source = {p["excl"]: p["id"] for p in perks if p["excl"] and p["section"] == "basic"}
    done = 0
    for p in perks:
        if p["section"] != "inter" or not p["excl"]:
            continue
        src_id = source[p["excl"]]
        for state in ("out", "over", "down"):
            src = np.array(Image.open(os.path.join(pdir, f"{src_id}-{state}.png")).convert("RGBA")).astype(np.int32)
            dst = np.array(Image.open(os.path.join(pdir, f"{p['id']}-{state}.png")).convert("RGBA")).astype(np.int32)
            sa, da = src[..., 3], dst[..., 3]
            amber = (src[..., 0] - src[..., 2] > 20) & (src[..., 0] > 70)
            amber = dilate(amber & (sa > 10), 2)
            mask = (sa > 10) & ((da < 20) | ((dist >= ICON_RING_INNER) & amber))
            out = dst.copy()
            out[mask] = src[mask]
            Image.fromarray(out.astype("uint8")).save(os.path.join(pdir, f"{p['id']}-{state}.png"))
        done += 1
    return done


def main() -> int:
    # 1. Perk icons: three states (out / over / down)
    pdir = os.path.join(OUT, "perks")
    os.makedirs(pdir, exist_ok=True)
    for p in PERKS:
        char_id = POS[p["symbol"]]["charId"]
        d = sprite_dir(int(char_id))
        copy(os.path.join(d, "1.png"), os.path.join(pdir, f"{p['id']}-out.png"))
        copy(os.path.join(d, "9.png"), os.path.join(pdir, f"{p['id']}-over.png"))
        copy(os.path.join(d, "10.png"), os.path.join(pdir, f"{p['id']}-down.png"))
    print("perks:", len(PERKS) * 3, "png")

    # 2. Class emblems on the exclusive intermediate perks
    print("emblems:", add_class_emblems(PERKS, pdir), "perks x 3 states")

    # 3. Battleframe icons (pcho): normal and hover (frame 2)
    fdir = os.path.join(OUT, "frames")
    os.makedirs(fdir, exist_ok=True)
    for num, sid in FRAME_IDS.items():
        d = sprite_dir(sid)
        for fr, suffix in ((1, ""), (2, "-over")):
            im = Image.open(os.path.join(d, f"{fr}.png")).convert("RGBA")
            # FFDec pads the 64x64 icon with a 2px margin
            if im.size == (68, 68):
                im = im.crop((2, 2, 66, 66))
            im.save(os.path.join(fdir, f"{num}{suffix}.png"))
    print("frames:", len(FRAME_IDS) * 2, "png")

    # 3b. "class locked" tint of the battleframe icons — used by the mobile
    #     header chip so restriction and lock states read differently.
    for num in FRAME_IDS:
        tint_icon(os.path.join(fdir, f"{num}.png"), os.path.join(fdir, f"{num}-locked.png"), LOCK_TINT)
    print("frames (locked tint):", len(FRAME_IDS), "png")

    # 4. Padlock button: crop the glyph out of the 129x96 sprite frame
    zdir = sprite_dir(1194)
    udir = os.path.join(OUT, "ui")
    os.makedirs(udir, exist_ok=True)
    for i in (1, 2, 3):
        im = Image.open(os.path.join(zdir, f"{i}.png")).convert("RGBA").crop(LOCK_BOX)
        im.save(os.path.join(udir, f"lock-{i}.png"))
    print("ui: lock", LOCK_BOX)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
