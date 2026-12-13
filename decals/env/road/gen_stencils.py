#!/usr/bin/env python3
"""Generate deduplicated stencil textures from rendered road sign PNGs.
1. Extract silhouette (alpha mask, flood-fill interior holes)
2. Scale-fit to the postprocessed texture canvas
3. Downscale to NxN -> bitmask key (SIG_RES)
4. Group by identical key
5. Save canonical stencil per group with 4-char hash filename
6. Output stencil_map.json
"""

import hashlib
import json
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

SCRIPT = Path(__file__).resolve().parent
PNG_DIR = SCRIPT / "png"
STENCIL_DIR = SCRIPT / "stencils"
MAP_FILE = SCRIPT / "stencil_map.json"
FILL_COLOR = (213, 213, 213, 255)  # #d5d5d5
SIG_RES = 16  # signature resolution (higher = more shape detail)
TEXTURE_SIZE = 128  # matches the `env/road/png/* 128na` postprocess rule


def flood_fill_exterior(mask: np.ndarray) -> np.ndarray:
    """Fill interior transparent holes. mask: 2D uint8, 1=opaque, 0=transparent."""
    h, w = mask.shape
    visited = np.zeros_like(mask, dtype=bool)
    q = deque()

    for x in range(w):
        if mask[0, x] == 0:
            q.append((0, x))
        if mask[h - 1, x] == 0:
            q.append((h - 1, x))
    for y in range(1, h - 1):
        if mask[y, 0] == 0:
            q.append((y, 0))
        if mask[y, w - 1] == 0:
            q.append((y, w - 1))

    while q:
        y, x = q.popleft()
        if visited[y, x]:
            continue
        visited[y, x] = True
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w:
                if mask[ny, nx] == 0 and not visited[ny, nx]:
                    q.append((ny, nx))

    result = mask.copy()
    result[(mask == 0) & ~visited] = 1
    return result


def downscale(mask: np.ndarray, res: int = SIG_RES) -> int:
    """Downscale binary mask to `res`x`res`, encode as int (row-major)."""
    h, w = mask.shape
    k = 0
    for y in range(res):
        for x in range(res):
            y0 = y * h // res
            y1 = (y + 1) * h // res
            x0 = x * w // res
            x1 = (x + 1) * w // res
            block = mask[y0:y1, x0:x1]
            if np.mean(block) > 0.5:
                k |= 1 << (y * res + x)
    return k


def scale_fit(mask: np.ndarray, size: int = TEXTURE_SIZE) -> np.ndarray:
    """Contain-fit a mask into the square texture canvas using nearest pixels."""
    h, w = mask.shape
    scale = min(size / h, size / w)
    fitted_h = round(h * scale)
    fitted_w = round(w * scale)
    resized = Image.fromarray(mask * 255).resize(
        (fitted_w, fitted_h), Image.Resampling.NEAREST
    )
    fitted = np.zeros((size, size), dtype=np.uint8)
    y0 = (size - fitted_h) // 2
    x0 = (size - fitted_w) // 2
    fitted[y0 : y0 + fitted_h, x0 : x0 + fitted_w] = (
        np.asarray(resized) > 0
    )
    return fitted


def key_hash(key: int) -> str:
    """SHA1 first 4 hex chars of the signature key."""
    return hashlib.sha1(str(key).encode()).hexdigest()[:4]


def save_stencil(mask: np.ndarray, path: Path):
    h, w = mask.shape
    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[mask == 1] = FILL_COLOR
    Image.fromarray(rgba, "RGBA").save(path)


def main():
    STENCIL_DIR.mkdir(exist_ok=True)
    sign_patterns = (
        "Vietnam_road_sign_*.png",
        "P127-*.png",
        "clearance-*.png",
        "vehicle-type-*.png",
    )
    png_files = [
        path for pattern in sign_patterns for path in sorted(PNG_DIR.glob(pattern))
    ]

    # Step 1: extract silhouettes + signature keys
    key_groups: dict[int, list[tuple[str, np.ndarray]]] = {}
    for p in png_files:
        arr = np.array(Image.open(p).convert("RGBA"))
        mask = (arr[:, :, 3] > 0).astype(np.uint8)
        filled = flood_fill_exterior(mask)
        fitted = scale_fit(filled)
        k = downscale(fitted)
        key_groups.setdefault(k, []).append((p.stem, fitted))

    # Step 2: save canonical stencil per group + build mapping
    mapping: dict[str, str] = {}
    groups: dict[str, list[str]] = {}
    new_count = 0

    for k, members in key_groups.items():
        h4 = key_hash(k)
        fname = f"stencil-{h4}"
        out_path = STENCIL_DIR / f"{fname}.png"
        if not out_path.exists():
            canonical = members[0][1]  # first member = nominated
            save_stencil(canonical, out_path)
            new_count += 1
        basenames = [name for name, _ in members]
        mapping.update({b: fname for b in basenames})
        groups[fname] = basenames

    # Step 3: print groups
    for fname in sorted(groups):
        members = groups[fname]
        print(f"\n{fname}  ({len(members)} signs)")
        for m in members:
            print(f"  {m}")

    MAP_FILE.write_text(json.dumps(mapping, indent=2, sort_keys=True))
    print(f"\nWrote {MAP_FILE}")
    print(f"  {len(mapping)} signs -> {len(groups)} unique stencils ({new_count} new, {len(groups) - new_count} cached)")


if __name__ == "__main__":
    main()
